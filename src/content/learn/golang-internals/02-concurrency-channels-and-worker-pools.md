---
id: golang-concurrency-channels-worker-pools
title: "Go concurrency without leaks"
description: "The scheduler, sharded maps, bounded worker pools and cancellation that always ends every goroutine."
track: golang-internals
level: advanced
prerequisites: [golang-memory-receivers-defer]
concepts: [gmp-scheduler, rwmutex, sharded-map, worker-pool, channels, context-cancellation, goroutine-leak]
tags: [golang, concurrency, channels, worker-pools, context]
order: 2
---

Goroutines are cheap, which makes them easy to launch—and dangerously easy to leak or deadlock. Production Go bugs rarely come from syntax; they come from lock contention on a single global map, channels closed from the wrong side, or workers parked forever on an unbuffered send after a caller timed out.

## The GMP Scheduler in Five Minutes

Go multiplexes thousands or millions of goroutines onto a small pool of OS threads using an **M:N scheduler** built around three entities:

- **G (Goroutine):** lightweight execution unit holding its own stack (~2 KB initial), instruction pointer, and scheduling state.
- **M (Machine):** an actual OS thread managed by the kernel.
- **P (Processor):** a logical scheduling context (count controlled by `GOMAXPROCS`) that holds a local run queue of runnable `G`s.

An `M` must hold a `P` to execute Go code. When a goroutine performs a blocking network call, Go's **netpoller** (`epoll`/`kqueue`) parks the `G` off the thread so the `M`/`P` immediately runs other goroutines—no OS thread wasted. When a `G` executes a blocking syscall, the `M` detaches its `P` so another `M` can keep executing work.

When one `P`'s local queue runs empty, it **work-steals** half the queue from another `P`, keeping all CPU cores busy without a single contended global lock.

## `sync.Mutex` vs. `sync.RWMutex` and Sharded Maps

For balanced read/write critical sections, prefer a plain `sync.Mutex`. It is simpler and carries slightly lower atomic overhead.

For **read-heavy workloads** (say 98% lookups, 2% writes—like an in-memory routing or threat-lookup cache), `sync.RWMutex` lets thousands of readers hold `RLock()` concurrently. Writers wait for active readers to finish and block new readers to prevent writer starvation.

### The Global Lock Tail-Latency Cliff

Even with `RWMutex`, a single map holding 2 million keys stalls the entire service during a TTL purge or write burst: holding `Lock()` pauses *every* reader across all cores.

The fix is **lock sharding**: split the map into parts, each with its own lock, and pick the part with a hash of the key. `hash/maphash` is fast and uses a random seed, so nobody can choose keys that all land in one shard:

```go
package cache

import (
    "hash/maphash"
    "sync"
)

const shardCount = 32

type shard struct {
    mu   sync.RWMutex
    data map[string]string
}

type ShardedMap struct {
    seed   maphash.Seed
    shards [shardCount]shard
}

func NewShardedMap() *ShardedMap {
    sm := &ShardedMap{seed: maphash.MakeSeed()}
    for i := range sm.shards {
        sm.shards[i].data = make(map[string]string)
    }
    return sm
}

func (sm *ShardedMap) getShard(key string) *shard {
    return &sm.shards[maphash.String(sm.seed, key)%shardCount]
}

func (sm *ShardedMap) Get(key string) (string, bool) {
    s := sm.getShard(key)
    s.mu.RLock()
    val, ok := s.data[key]
    s.mu.RUnlock()
    return val, ok
}

func (sm *ShardedMap) Set(key, val string) {
    s := sm.getShard(key)
    s.mu.Lock()
    s.data[key] = val
    s.mu.Unlock()
}
```

When a background sweeper cleans shard 7, shards 0–6 and 8–31 keep serving reads at full speed. If keys are spread evenly, contention drops sharply. It does nothing for a single key that everybody wants.

### Two Deadlock Rules

- **Never mutate a map under `RLock()`**—not even "lazy expiration" deleting an expired key.
- **Never upgrade `RLock()` to `Lock()`** without calling `RUnlock()` first. That guarantees an instant self-deadlock.

## Bounded Worker Pools and Channel Ownership

Launching one goroutine per incoming URL or message without a bound works until a traffic spike spawns 500,000 goroutines and blows up downstream services or container RAM. A **bounded worker pool** caps concurrency explicitly.

### Golden Rules of Channel Lifecycle

1. **The producer owns and closes `jobs`.** Workers iterate with `for job := range jobs` and exit cleanly when `jobs` closes.
2. **Never close a shared fan-in `results` channel from individual workers.** Two workers closing the same channel—or one sending after another closes—causes `panic: send on closed channel`.
3. **Call `wg.Add(1)` before spawning each goroutine**, pass `&wg` by pointer (never value), and run `wg.Wait(); close(results)` inside a **dedicated coordinator goroutine**.

Why must `wg.Wait(); close(results)` run in its own goroutine? Because if the caller executes `wg.Wait()` *before* ranging over `results`, it works only by accident when `cap(results) >= numJobs`. The moment `numJobs > cap(results)` (say `cap(results) == 1`), workers block trying to send into the full `results` channel while the caller blocks in `wg.Wait()`—**classic deadlock**.

## Context Cancellation, Deterministic `select`, and `FetchAllFeeds`

When a caller times out after 200 ms, every producer and worker must stop promptly. Wrapping channel sends and receives with `<-ctx.Done()` prevents orphaned goroutines from blocking forever.

There is one subtle trap: when **both** `ctx.Done()` and a channel send are ready simultaneously, Go's `select` chooses **uniformly at random (50/50)**. An `if ctx.Err() != nil { return }` check right before each send avoids most stale results. It can't avoid all of them, because the context can be cancelled just after the check. So the caller must check `ctx.Err()` too, and treat the results as incomplete when it is set.

Here is the complete, leak-free `FetchAllFeeds` pattern combining all of these rules:

```go
package fetcher

import (
    "context"
    "sync"
)

type FeedResult struct {
    URL  string
    Data []byte
    Err  error
}

type FetchFunc func(ctx context.Context, url string) ([]byte, error)

func FetchAllFeeds(
    ctx context.Context,
    urls []string,
    maxWorkers int,
    fetch FetchFunc,
) []FeedResult {
    if len(urls) == 0 {
        return nil
    }
    if maxWorkers <= 0 {
        maxWorkers = 1
    }
    if maxWorkers > len(urls) {
        maxWorkers = len(urls)
    }

    ctx, cancel := context.WithCancel(ctx)
    defer cancel()

    jobs := make(chan string)
    results := make(chan FeedResult)

    var wg sync.WaitGroup
    for i := 0; i < maxWorkers; i++ {
        wg.Add(1)
        go func() {
            defer wg.Done()
            for {
                select {
                case <-ctx.Done():
                    return
                case url, ok := <-jobs:
                    if !ok {
                        return
                    }
                    // Don't start work after cancellation
                    if ctx.Err() != nil {
                        return
                    }

                    data, err := fetch(ctx, url)
                    res := FeedResult{URL: url, Data: data, Err: err}

                    // select picks at random when both cases are ready
                    if ctx.Err() != nil {
                        return
                    }
                    select {
                    case results <- res:
                    case <-ctx.Done():
                        return
                    }
                }
            }
        }()
    }

    // Producer goroutine owns closing jobs
    go func() {
        defer close(jobs)
        for _, url := range urls {
            if ctx.Err() != nil {
                return
            }
            select {
            case jobs <- url:
            case <-ctx.Done():
                return
            }
        }
    }()

    // Coordinator goroutine waits for workers and closes results
    go func() {
        wg.Wait()
        close(results)
    }()

    collected := make([]FeedResult, 0, len(urls))
    for res := range results {
        collected = append(collected, res)
    }
    return collected
}
```

Since Go 1.25, `wg.Go(func() { ... })` replaces the `Add` and `Done` pair.

### Testing for Zero Goroutine Leaks

Always run concurrency tests with `-race` and verify goroutine counts settle back to baseline after cancellation:

```go
func TestFetchAllFeeds_NoLeakOnCancel(t *testing.T) {
    before := runtime.NumGoroutine()
    ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
    defer cancel()

    urls := make([]string, 200)
    for i := range urls {
        urls[i] = fmt.Sprintf("https://example.com/feed-%d", i)
    }

    _ = FetchAllFeeds(ctx, urls, 16, func(ctx context.Context, _ string) ([]byte, error) {
        select {
        case <-time.After(2 * time.Second):
            return []byte("ok"), nil
        case <-ctx.Done():
            return nil, ctx.Err()
        }
    })

    time.Sleep(30 * time.Millisecond)
    if after := runtime.NumGoroutine(); after > before+1 {
        t.Fatalf("goroutine leak detected: before=%d after=%d", before, after)
    }
}
```

Run it with `go test -race ./...` in CI.

## Summary Checklist

- Prefer `sync.RWMutex` for read-heavy maps, and split into 32–64 shards with `hash/maphash` when purge/write pauses show up in p99.
- Keep channel ownership unambiguous: producer closes `jobs`; dedicated coordinator goroutine runs `wg.Wait(); close(results)`.
- Guard both producer sends and worker sends with `select` + `<-ctx.Done()`, check `ctx.Err()` before starting work, and let the caller check it at the end.
- Validate cancellation paths under `go test -race` and assert `runtime.NumGoroutine()` returns to baseline.

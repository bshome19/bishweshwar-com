---
title: "Making a rate limiter fast without lying about it"
description: "Why RateShield uses 64 locks, where the allocations went, and how a benchmark once told me something wrong."
category: "go"
technologies: ["Go", "sync.Mutex", "hash/maphash", "go test -bench"]
github: "https://github.com/bshome19/rateshield"
simulator: rate-limiter
order: 2
---

A rate limiter runs on every request, so it should cost next to nothing. These are notes from making the in-memory store of [RateShield](/projects/rateshield/) fast. The simulator above shows what the four algorithms decide. This page is about how quickly they do it.

## One lock is a queue

The obvious design is a map protected by a mutex. It is correct, and with one goroutine it is fast. With many, they all wait for the same lock, however different their keys are.

A read-write lock does not help. Every check changes a counter, so every check is a write.

## 64 locks

The store splits its keys over 64 shards, each a small map with its own mutex. A hash of the key picks the shard:

```go
type shard struct {
	mu   sync.Mutex
	data map[entryKey]*memEntry
	_    [48]byte // fills the rest of a 64-byte cache line
}

func (m *Memory) getShard(key string) *shard {
	idx := maphash.String(m.seed, key) & (numShards - 1)
	return m.shards[idx]
}
```

Three details matter here:

- **64 is a power of two**, so `& 63` replaces a division.
- **The padding** keeps two shards out of the same cache line. Otherwise, locking one would slow down a core that uses its neighbour, although they share nothing.
- **The hash has a random seed**, chosen when the program starts. An attacker cannot prepare keys that all land in one shard.

## No garbage

Allocating memory for each check would be slower, and would give the garbage collector work in proportion to your traffic. The result is a small struct returned by value, which stays on the stack. Benchmarks run with `-benchmem`, and the number of allocations per check is zero.

## Results

| Algorithm | 64 keys | One key |
| :--- | ---: | ---: |
| Token bucket | 62 ns | 199 ns |
| Fixed window | 60 ns | 181 ns |
| Sliding window counter | 61 ns | 184 ns |
| Sliding window log | not measured | 850 ns |

Measured on an Apple M5 with Go 1.27 and 10 goroutines. Each number is the median of six runs.

The second column is the one to worry about. If all traffic has the same key, sharding does nothing and everyone queues again.

## The number I got wrong

I first described RateShield as making 28 million decisions a second. The benchmark did say so, but it ran on all CPU cores, and the figure was their total. Read as the speed of one check, it was misleading.

`b.RunParallel` divides the elapsed time by the operations of all goroutines together. If 10 of them each finish an operation in 300 ns, it reports about 30 ns per operation. That is a measure of throughput. Nobody's request takes 30 ns.

What I do now:

- say how many goroutines ran, and on which machine
- show the case that looks bad next to the one that looks good
- repeat the benchmark and give the median
- compare with what surrounds it: next to a Redis round trip of half a millisecond, none of these numbers matter

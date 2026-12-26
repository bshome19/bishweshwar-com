---
title: "RateShield"
description: "Rate limiting for Go services that keeps working when Redis goes down."
status: "active"
category: "Distributed systems"
technologies: ["Go", "Redis", "Lua"]
github: "https://github.com/bshome19/rateshield"
docs: "https://pkg.go.dev/github.com/bshome19/rateshield"
featured: true
facts:
  - "Four algorithms: token bucket, fixed window, sliding window counter and sliding window log."
  - "Middleware for net/http, Gin, Fiber, Echo and Chi."
  - "A core module with no dependencies. Redis and each framework are separate modules."
  - "Still before v1.0, so the API can change."
order: 1
---

## The problem

An API that runs on several servers has to count requests in one shared place, usually Redis. That works until Redis is slow or unreachable. Then most services either let every request through, or fail requests that have nothing wrong with them.

RateShield takes a third way. Each server keeps limiting from its own memory, with its share of the limit, until Redis is back.

## How the failover works

1. A request that fails on Redis is checked in memory instead.
2. After five failures in a row a circuit breaker opens, and requests stop waiting for Redis.
3. After five seconds, one request at a time tries Redis again. Two successes in a row close the breaker.

```go
resilient, err := store.NewFallback(store.FallbackConfig{
	Primary:             redisStore,
	Secondary:           store.NewMemory(),
	FallbackScaleFactor: 0.25, // 4 servers, so each allows a quarter of the limit
	OnFallback: func(ctx context.Context, key string, err error) {
		slog.WarnContext(ctx, "rate limiting from memory", "error", err)
	},
})
```

You can try a small model of this in the [failover lab](/labs/distributed-systems/failover-patterns/).

There are limits to what this can promise. Counts do not carry over, so a client can get a few extra requests at the switch. Each server also needs to know its share, which means setting the scale factor to match the number of servers.

## Correct counts across servers

Two servers that read a counter at the same moment can both see 99 and both allow request 100. RateShield runs the whole check as one Lua script inside Redis, so nothing can happen in between. The script uses the Redis clock, so servers whose clocks disagree still agree on when a window starts. It also works on Redis Cluster.

## Fast enough to forget about

The in-memory store splits its keys over 64 shards, each with its own lock. Clients only wait for each other when their keys land in the same shard.

| Algorithm | Many keys | One key |
| :--- | ---: | ---: |
| Token bucket | 62 ns | 199 ns |
| Fixed window | 60 ns | 181 ns |
| Sliding window counter | 61 ns | 184 ns |
| Sliding window log | not measured | 850 ns |

Time per check on an Apple M5 with Go 1.27 and 10 goroutines, the median of six runs. "Many keys" uses 64 keys. No check allocates memory. With Redis, the network round trip costs far more than any of these.

## How it is tested

- 10,000 goroutines hit a bucket of 5,000 that refills at 1,000 a second. 5,028 requests were allowed in the 29 ms the test took, which is the bucket plus what refilled in that time.
- 2,000 concurrent requests went through the Lua scripts with a limit of 1,000. Exactly 1,000 were allowed.
- Two servers shared a limit of 20 while a real Redis was stopped and started. They allowed 20 requests before, 20 during and 20 after.

## What I learned

The hardest part was not the speed. It was working out who the client is. Behind a proxy, every request seems to come from the proxy, and the header that names the real client can be faked by anyone. RateShield now ignores that header unless you list the proxies you trust.

I wrote more about the design in [How I built RateShield](/blog/building-rateshield/).

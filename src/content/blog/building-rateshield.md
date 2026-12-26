---
title: "How I built RateShield, a rate limiter for Go"
description: "From a counter in a map to surviving a Redis outage, including the parts I got wrong the first time."
pubDate: 2026-07-19
updatedDate: 2026-12-26
category: "go"
tags: ["go", "redis", "rate-limiting", "distributed-systems"]
original:
  name: "Medium"
  url: "https://medium.com/@bshome19/28-million-decisions-per-second-zero-allocations-one-rate-limiter-c13e67ac1e7c"
---

The first version of this post claimed 28 million decisions a second in its title. That was the total for all CPU cores, not the speed of one check. It also gave wrong advice about running behind a proxy. If you used `KeyByIP` behind a proxy because of it, please read [Who is the client?](#who-is-the-client)

## Why limit at all

Picture a restaurant with 50 tables and a kitchen that can cook 30 orders an hour. At seven, 400 people walk in at once. Nobody stops them, orders get lost, and by quarter past the restaurant closes. It did not run out of food. It lost control of the flow.

The host at the door who says "20 minutes, here is your buzzer" is a rate limiter. In software it protects you from three things: attackers who try thousands of passwords, bots that buy every ticket in the first second, and your own app when a bug makes it send the same request forever.

The rule is simple: this many requests in this much time, and then please wait. Applying it correctly on many servers is the hard part.

## Four problems

**Many servers.** If each server counts for itself, a client can send 99 requests to each of them. All servers need one shared count, and Redis is the usual place for it.

**Races.** Two servers read the count at the same moment. Both see 99, and both allow the request. Reading, checking and updating must be one step.

**Locks.** Inside one server, thousands of goroutines want to update counts. With a single lock, they queue.

**Redis goes down.** Then you can fail every request, let every request through, or count locally until it is back.

RateShield is my attempt to solve all four in one library.

## Using it

```go
// 100 requests a minute for each client address
limiter, err := rateshield.New(
	rateshield.WithAlgorithm(rateshield.SlidingWindowCounterAlgorithm),
	rateshield.WithLimit(100),
	rateshield.WithWindow(time.Minute),
)
if err != nil {
	log.Fatal(err)
}
defer limiter.Close()

protected := middleware.StdlibSimple(limiter)(mux)
log.Fatal(http.ListenAndServe(":8080", protected))
```

There is also middleware for Gin, Fiber, Echo and Chi. A client over the limit gets a 429 with a `Retry-After` header.

Inside, there are three layers. Middleware works out who the client is, an algorithm decides, and a store keeps the counts. Going from one server to ten means changing the store and nothing else.

## Four ways to count

**Token bucket.** A bucket holds 100 coins and gains ten a second. Each request costs one. After a quiet spell the bucket is full, so a client can send a short burst. This is the default because it matches how people use apps.

**Fixed window.** Count the requests in each minute. It is simple, but a client can send 100 requests at 12:59:59 and 100 more a second later.

**Sliding window counter.** Blend the previous minute into the current one:

$$
\text{estimate} = \text{previous} \times (1 - \text{elapsed share}) + \text{current}
$$

If you made 80 requests in the last minute and this one is 30% over, the estimate starts at 56. It assumes the earlier requests were spread evenly, and it only needs two numbers per client.

**Sliding window log.** Keep the time of every request. It is exact, but memory grows with the limit.

You can compare them in the [rate limiter lab](/labs/go/rateshield-engine/).

## 64 locks instead of one

The in-memory store splits its keys over 64 shards, each with its own lock. A hash of the key picks the shard, so two clients rarely wait for each other. The hash uses a random seed, which stops an attacker from choosing keys that all land in one shard.

On an Apple M5 with 10 goroutines, a check takes about 60 ns across 64 keys, without allocating memory. When every goroutine uses the same key, it takes 180 to 200 ns. With Redis, the network matters far more than either number.

## One step in Redis

For several servers, the whole check runs inside Redis as a Lua script. This is the fixed window, simplified:

```lua
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
local key = KEYS[1] .. ':fw:' .. math.floor(now / tonumber(ARGV[2]))

local count = tonumber(redis.call('GET', key) or '0')
if count + 1 > tonumber(ARGV[1]) then
    return {0, 0}
end
count = redis.call('INCR', key)
redis.call('PEXPIRE', key, tonumber(ARGV[2]) * 2)
return {1, tonumber(ARGV[1]) - count}
```

Redis runs one script at a time, so nothing can happen between the read and the write. The script uses the clock in Redis, because the clocks of your servers may disagree about when a minute starts.

An early version of the log algorithm called `math.random()` to give each request an ID. A script that Redis copies to its replicas should give the same result every time, so a counter replaced it.

## Surviving an outage

`NewFallback` wraps the Redis store and switches to memory when Redis fails. A circuit breaker opens after five failures in a row, so requests stop waiting. After five seconds, one request at a time checks whether Redis is back.

```go
resilient, err := store.NewFallback(store.FallbackConfig{
	Primary:             redisStore,
	Secondary:           store.NewMemory(),
	FallbackScaleFactor: 0.25, // 4 servers, so each allows a quarter of the limit
	OnPrimaryError: func(ctx context.Context, err error) {
		log.Printf("Redis error, limiting from memory: %v", err)
	},
})
```

The scale factor matters. Without it, each server allows the full limit, and four of them allow four times as much. I wrote about this part in [its own post](/blog/multi-tier-failover-distributed-rate-limiting/).

## Who is the client?

This is what I got wrong the first time.

Behind a proxy, the client's address arrives in a header called `X-Forwarded-For`. Anyone can send that header:

```http
X-Forwarded-For: 1.2.3.4
```

If you trust it, an attacker gets a fresh limit by inventing a new address for each request. So RateShield ignores it and uses the address that opened the connection.

That is right for a server on the open internet. Behind a proxy, that address belongs to the proxy, and all your users would share one limit. You have to say which proxies you trust:

```go
clientIP, err := rateshield.NewTrustedIPExtractor(rateshield.TrustedIPConfig{
	TrustedProxies: []string{"10.0.0.0/8"}, // your proxies' addresses
})
if err != nil {
	log.Fatal(err)
}

protected := middleware.Stdlib(middleware.Config{
	Limiter:      limiter,
	KeyExtractor: clientIP,
})(mux)
```

Fiber works differently, and the [README explains how](https://github.com/bshome19/rateshield#readme).

## Testing it

**10,000 goroutines, one bucket.** The bucket holds 5,000 and refills at 1,000 a second. All goroutines finished in 29 ms, with 5,028 requests allowed. The extra 28 are coins that dropped in during the test. The race detector found nothing.

**2,000 requests through the Lua scripts.** With a limit of 1,000, exactly 1,000 were allowed. This runs against a simulated Redis. Other tests use real servers and a cluster.

**Stopping Redis.** Two servers shared a limit of 20 and a client sent 40 requests. They allowed 20 while Redis was running, 20 after I stopped it, and 20 when it was back.

## Try it

RateShield is free under the MIT License and still before v1.0, so the API can change. If something is missing or confusing, please [open an issue](https://github.com/bshome19/rateshield/issues).

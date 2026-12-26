---
title: "Keeping rate limits when Redis goes down"
description: "Letting everything through is risky and blocking everything is worse. Here is the third option, and what it cannot promise."
pubDate: 2026-09-20
updatedDate: 2026-12-26
category: "distributed-systems"
tags: ["redis", "circuit-breaker", "rate-limiting", "go"]
---

If your API runs on several servers, its rate limits probably live in Redis. All servers count in one place, so a client cannot get around the limit by reaching a different server.

That makes Redis part of every request. So what should happen when it stops answering?

## The two easy answers

**Let everything through.** This is called failing open. Your users notice nothing, but you have no limits at the moment your system is already in trouble. For a login page, it also means that an attacker who can disturb Redis can guess passwords freely.

**Block everything.** This is failing closed. The limit holds, but a problem in a counter has now taken down the whole API.

Each is right for some endpoints. Failing closed is a sensible choice for logins and password resets. For everything else, there is something better.

## Count locally

Every server has memory of its own. When Redis is gone, each one can count the requests it sees and enforce part of the limit.

The part matters. If the limit is 100 a minute and each of four servers allows 100, clients can get 400. So each server should allow

$$
\max\left(1, \left\lfloor \frac{\text{limit}}{\text{servers}} \right\rfloor\right)
$$

which is 25 here. In [RateShield](/projects/rateshield/), my rate limiter for Go, you set this with `FallbackScaleFactor: 0.25`.

This assumes that the load balancer spreads each client evenly. If it sends all of a client's requests to one server, that client gets 25 during the outage, not 100. I think that is the right side to be wrong on.

## Stop asking a dead server

Suppose Redis does not refuse connections but hangs. Every request then waits for a timeout before it falls back to memory. The limits still work, but your API is now slow, and the waiting requests pile up.

A circuit breaker solves this. It is a small state machine:

```
              5 failures in a row
   closed ───────────────────────────▶ open
     ▲                                  │
     │ 2 successes                      │ 5 seconds pass
     │                                  ▼
     └────────────────────────────  half-open
                                 (one probe at a time;
                                  a failure opens it again)
```

While it is closed, requests go to Redis. After five failures in a row it opens, and requests go straight to memory. After five seconds it lets one request try Redis. Two good answers close it again.

The [failover lab](/labs/distributed-systems/failover-patterns/) lets you switch Redis off and watch four breakers do this.

## Make the first failures short

The breaker needs five failures to open, and somebody waits for each of them. When I made Redis hang, the default settings of go-redis held each of those requests for five seconds. With 200 ms timeouts and no retries, they waited 0.2 seconds.

```go
rdb := redis.NewClient(&redis.Options{
	Addr:         "localhost:6379",
	DialTimeout:  200 * time.Millisecond,
	ReadTimeout:  200 * time.Millisecond,
	WriteTimeout: 200 * time.Millisecond,
	MaxRetries:   -1, // no retries
})
```

One thing must not count as a failure: a client that hangs up. If a canceled request counted, a few impatient users could open the breaker while Redis is perfectly healthy.

## What this cannot promise

**The switch is not exact.** Memory starts empty. A client that had used up its limit in Redis gets a small new allowance when the servers switch, and the same can happen on the way back.

**The number of servers is a setting.** If you scale from four servers to eight and forget to change the factor, you allow twice the limit during an outage. You could track the number of servers automatically, but that needs another shared system, which can also fail.

**A partial failure looks strange.** If one server loses its connection to Redis and the others do not, that server limits by itself while the rest share. The total is then a bit over the limit.

I can live with all three. The limit is roughly right during the outage and exact again afterwards, and nobody's request failed because of a counter.

## Test it by breaking it

A fallback you have never seen working is a guess. For RateShield I run two servers with a shared limit of 20, send 40 requests, and stop the real Redis between rounds:

| Redis | Allowed |
| :--- | ---: |
| Running | 20 |
| Stopped | 20 (10 by each server) |
| Running again | 20 |

You can [run the same demo](https://github.com/bshome19/rateshield/tree/main/examples/distributed) with Go and Docker.

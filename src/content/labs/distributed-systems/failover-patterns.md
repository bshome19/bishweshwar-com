---
title: "Failing over from Redis to memory"
description: "Four servers, one shared limit, and a switch that takes Redis away."
category: "distributed-systems"
technologies: ["Circuit breakers", "Redis", "Go"]
github: "https://github.com/bshome19/rateshield"
simulator: failover
order: 1
---

## Things to try

**Take Redis down and watch the labels.** For a second or two the servers keep trying Redis. Each failed attempt is answered from memory. After five failures in a row, a server's breaker opens and the label changes to "from memory".

**Look at the total.** It stays at 8 a second. During the outage each server allows a quarter of the limit, which is 2 a second.

**Bring Redis back.** Nothing happens at first. Each breaker waits until five seconds have passed since it opened, then lets one request through as a probe. After two good answers it closes.

**Do it quickly.** Turn Redis off and on again within a second. No server reaches five failures, so no breaker opens. A short hiccup should not change how the system works.

## Why the breaker is needed

Without one, limits would still hold, because each failed request falls back to memory. But every request would first wait for Redis to time out. With a timeout of 200 ms, that is 200 ms on every call for as long as the outage lasts.

With a breaker, five requests on each server wait, and after that one every five seconds.

## What the model leaves out

- In the model a failed call to Redis takes no time. In practice it takes as long as your timeout.
- Requests are spread perfectly over the servers. A real load balancer is less even, so some servers run out of their share while others have room.
- Everything uses a fixed window of one second. The real library supports four algorithms.

The simulator uses the same thresholds as [RateShield](/projects/rateshield/): five failures, five seconds and two successes. The reasoning behind them is in [Keeping rate limits when Redis goes down](/blog/multi-tier-failover-distributed-rate-limiting/).

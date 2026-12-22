---
id: golang-production-hardening-profiling
title: "Production Go Hardening: Timeouts, Graceful Shutdown, pprof, and GOMEMLIMIT"
description: "Harden Go microservices for real traffic with explicit http.Server and http.Client timeouts, connection reuse, SIGTERM draining, internal-only pprof, GOMEMLIMIT tuning, and wrapped error inspection."
track: golang-internals
module: production-operations
level: advanced
duration: 22
prerequisites: [golang-concurrency-channels-worker-pools]
concepts: [http-timeouts, keep-alive, graceful-shutdown, pprof, gomemlimit, error-wrapping]
tags: [advanced, golang, production, http, shutdown, pprof, gomemlimit]
order: 3
---

# Production Go Hardening: Timeouts, Graceful Shutdown, `pprof`, and `GOMEMLIMIT`

The default examples in Go's standard library docs optimize for brevity, not survival on the public internet. Calling `http.ListenAndServe(":8080", nil)` or `&http.Client{}` leaves your service defenseless against slow clients, hung downstreams, dropped in-flight requests during deploys, and Linux OOM kills.

Here is the minimum hardening baseline every production Go service should ship with.

---

## Never Ship Default `http.Server` or `http.Client`

Neither `http.ListenAndServe` nor `&http.Client{}` sets timeouts. One stalled client trickling a byte every 30 seconds (Slowloris) or one wedged upstream dependency can pin goroutines and file descriptors indefinitely until the service stops answering health checks.

### Hardened `http.Server`

```go
srv := &http.Server{
    Addr:              ":8080",
    Handler:           mux, // Dedicated ServeMux, NEVER http.DefaultServeMux
    ReadHeaderTimeout: 5 * time.Second,
    ReadTimeout:       15 * time.Second,
    WriteTimeout:      30 * time.Second,
    IdleTimeout:       60 * time.Second,
    MaxHeaderBytes:    1 << 20, // 1 MiB
}
```

- `ReadHeaderTimeout`: stops Slowloris attacks before headers finish arriving.
- `ReadTimeout`: bounds total header + body read time.
- `WriteTimeout`: bounds handler execution + response write (skip or relax only for explicit streaming endpoints using `http.ResponseController`).
- `IdleTimeout`: reclaims idle keep-alive sockets promptly.

### Hardened `http.Client` and TCP Reuse

By default, `http.DefaultTransport` sets `MaxIdleConnsPerHost: 2`. Under high outbound QPS to a single internal service, 98% of your connections are torn down and re-handshaked on every request.

```go
transport := &http.Transport{
    MaxIdleConns:        256,
    MaxIdleConnsPerHost: 64,
    IdleConnTimeout:     90 * time.Second,
    TLSHandshakeTimeout: 5 * time.Second,
}

client := &http.Client{
    Transport: transport,
    Timeout:   10 * time.Second,
}
```

**Always drain and close `resp.Body`**—even when you don't care about the response payload:

```go
defer func() {
    _, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 64<<10))
    _ = resp.Body.Close()
}()
```

If you call `resp.Body.Close()` without reading the remaining bytes, Go cannot return the underlying TCP socket to the keep-alive pool. Under high QPS, your pod burns ephemeral ports and triggers `TIME_WAIT` exhaustion.

---

## Graceful Shutdown on `SIGTERM`

When Kubernetes rotates pods, `kubelet` sends `SIGTERM`. Calling `srv.Close()` immediately cuts open TCP sockets and returns connection reset errors to clients.

Instead, follow an ordered shutdown sequence:

1. Trap `SIGTERM` and `SIGINT` with `signal.NotifyContext`.
2. Stop accepting new connections and drain in-flight HTTP/gRPC requests with `srv.Shutdown(shutdownCtx)`.
3. Flush async Kafka producers, telemetry batches, and structured loggers.
4. Close database and Redis connection pools last, after handlers finish using them.

```go
ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, syscall.SIGINT)
defer stop()

errCh := make(chan error, 1)
go func() {
    if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
        errCh <- err
    }
}()

select {
case err := <-errCh:
    return fmt.Errorf("server failed: %w", err)
case <-ctx.Done():
    stop()
}

shutdownCtx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
defer cancel()

if err := srv.Shutdown(shutdownCtx); err != nil {
    return fmt.Errorf("graceful shutdown failed: %w", err)
}

// Now safe to flush producers and close DB/Redis pools
producer.Close()
dbPool.Close()
return nil
```

---

## Safe `net/http/pprof` Exposure

Importing `_ "net/http/pprof"` silently registers profiling endpoints onto `http.DefaultServeMux`. If your public server passes `nil` to `ListenAndServe`, you have just exposed live heap, goroutine, and CPU profiles to the entire internet.

Bind `pprof` strictly to a **dedicated internal mux** listening on `127.0.0.1` or an unexposed admin port:

```go
adminMux := http.NewServeMux()
adminMux.HandleFunc("/debug/pprof/", pprof.Index)
adminMux.HandleFunc("/debug/pprof/cmdline", pprof.Cmdline)
adminMux.HandleFunc("/debug/pprof/profile", pprof.Profile)
adminMux.HandleFunc("/debug/pprof/symbol", pprof.Symbol)
adminMux.HandleFunc("/debug/pprof/trace", pprof.Trace)

adminSrv := &http.Server{
    Addr:              "127.0.0.1:6060",
    Handler:           adminMux,
    ReadHeaderTimeout: 5 * time.Second,
}
```

Use `go tool pprof` during incidents to diagnose without guessing:
- **CPU spikes:** `pprof -http=:9090 http://127.0.0.1:6060/debug/pprof/profile?seconds=30`
- **Memory bloat:** `pprof -inuse_space http://127.0.0.1:6060/debug/pprof/heap`
- **Leaked/blocked goroutines:** `curl -s http://127.0.0.1:6060/debug/pprof/goroutine?debug=2`

---

## Preventing Exit Code 137 with `GOMEMLIMIT`

By default, Go's GC targets doubling the live heap (`GOGC=100`). In a container with a **1 GiB memory limit**, a service holding a 550 MiB live heap waits until ~1.1 GiB to finish collecting—so the Linux kernel OOM killer sends `SIGKILL` (**Exit Code 137**) before GC even completes.

Setting **`GOMEMLIMIT` to ~85% of the container memory limit** (e.g., `GOMEMLIMIT=870MiB` for a `1Gi` pod limit) tells Go's runtime to run GC more aggressively as memory approaches the soft ceiling, leaving headroom for stacks, runtime overhead, and OS page cache.

Keep `GOMEMLIMIT` explicitly paired with Kubernetes `resources.limits.memory`, and watch heap `inuse_space` alongside GC CPU fraction—if your live heap genuinely exceeds `GOMEMLIMIT`, GC will thrash at 100% CPU trying to stay under the ceiling.

---

## Structured Errors with `%w`, `errors.Is`, and `errors.As`

Never compare returned errors with `==` once you wrap context with `fmt.Errorf("load user %d: %w", id, err)`. Direct equality breaks as soon as an error is wrapped.

```go
// Sentinel check across any number of %w wraps:
if errors.Is(err, sql.ErrNoRows) {
    return nil, ErrNotFound
}

// Typed error extraction across wraps:
var netErr net.Error
if errors.As(err, &netErr) && netErr.Timeout() {
    metrics.IncTimeout()
}
```

Use `%w` when callers should programmatically inspect the underlying cause, and `%v` when you intentionally want to hide an internal dependency error behind a stable boundary.

---

## Summary Checklist

- Configure explicit `ReadHeaderTimeout`, `ReadTimeout`, `WriteTimeout`, and `IdleTimeout` on `http.Server`, and never use `http.DefaultServeMux`.
- Tune `http.Transport.MaxIdleConnsPerHost` and drain/close `resp.Body` so keep-alive TCP connections are reused.
- Handle `SIGTERM` via `signal.NotifyContext`, drain with `srv.Shutdown(ctx)`, then flush buffers and close pools.
- Expose `pprof` only on loopback/internal admin ports.
- Set `GOMEMLIMIT` to ~85% of the container memory limit to avoid Exit Code 137 OOM kills.
- Inspect wrapped (`%w`) errors with `errors.Is` and `errors.As`.

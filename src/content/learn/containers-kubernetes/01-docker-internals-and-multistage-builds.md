---
id: docker-internals-multistage-builds
title: "Docker Internals: Namespaces, cgroups, Multi-Stage Go Builds, and Networking"
description: "Go beneath Docker commands to understand Linux Namespaces and cgroups, ship 15 MB distroless non-root Go images, and choose between bridge, host, none, and overlay networking."
track: containers-kubernetes
module: container-foundations
level: intermediate
duration: 22
prerequisites: [foundations-computer-architecture]
concepts: [containers, namespaces, cgroups, multistage-dockerfile, distroless, docker-networking]
tags: [intermediate, docker, containers, linux, security, networking]
order: 1
---

# Docker Internals: Namespaces, cgroups, Multi-Stage Go Builds, and Networking

A container is not a "miniature VM." When you run `docker run`, no hypervisor boots and no second kernel loads. You are launching a regular Linux process with two kernel features wrapped around it to control **what it can see** and **how much hardware it can consume**.

Understanding those primitives immediately explains why containers start in milliseconds, why root containers are dangerous, and why your Go Docker image doesn't need to be 800 MB.

---

## Containers vs. Virtual Machines

| Dimension | Virtual Machine | Container |
| --- | --- | --- |
| Isolation boundary | Hardware virtualization (Hypervisor) | Shared host Linux kernel |
| Guest OS | Full kernel + userland per VM | Userland filesystem layers only |
| Boot time | Tens of seconds | Milliseconds |
| Overhead | High RAM/CPU tax per VM | Near-native process performance |
| Blast radius | Strong VM boundary | Kernel exploit risks host breakout |

Two Linux kernel primitives do the heavy lifting:

1. **Namespaces (Visibility / Isolation):**
   - `pid`: the container sees its own PID 1 and cannot inspect host processes.
   - `net`: isolated network interfaces, routing tables, and ports.
   - `mnt`: isolated filesystem mount tree (powered by OverlayFS layers).
   - `uts`: isolated hostname/domain name.
   - `ipc`: isolated System V IPC and POSIX message queues.
   - `user`: maps container UIDs to unprivileged host UIDs.
2. **cgroups (Resource Caps / Accounting):**
   - Enforces hard ceilings on CPU quota (via Linux CFS), resident memory (RAM), block I/O, and PID counts so one noisy container cannot starve its neighbors.

Because all containers share the host kernel, running a container as `root` with `--privileged` or unnecessary Linux capabilities (`CAP_SYS_ADMIN`, `CAP_NET_ADMIN`) collapses that security boundary. Always run production workloads as a non-root user with minimal capabilities and a read-only root filesystem where possible.

---

## Multi-Stage Go Dockerfiles (`distroless:nonroot`)

Shipping the `golang` build image puts the compiler, package manager, shell, and ~800 MB of OS utilities into production—slowing Kubernetes image pulls and inflating your CVE scanner report.

Go compiles cleanly to a single static binary with `CGO_ENABLED=0`. Multi-stage builds exploit that:

```dockerfile
# Stage 1: Build static Go binary
FROM golang:1.23-bookworm AS builder

WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build \
    -trimpath \
    -ldflags="-s -w" \
    -o /out/service ./cmd/service

# Stage 2: Minimal immutable runtime image
FROM gcr.io/distroless/static-debian12:nonroot

COPY --from=builder /out/service /service
USER nonroot:nonroot
EXPOSE 8080

ENTRYPOINT ["/service"]
```

### What Multi-Stage Builds Actually Buy You

- **Tiny image size:** ~15 MB instead of ~800 MB, dramatically speeding up autoscaling pod pulls.
- **Minimal attack surface:** no `/bin/sh`, no `curl`, no `apt`, and far fewer OS package CVEs.
- **Non-root by default:** `nonroot` (UID `65532`) avoids running application code as UID 0.
- **Layer caching:** copying `go.mod` / `go.sum` before source files caches downloaded modules across builds.

**Common misconception:** multi-stage builds shrink image size **on disk** and attack surface—they do **not** reduce runtime heap/RAM usage of the running Go binary. And because `distroless` contains no shell, you debug live pods using **ephemeral debug containers** (`kubectl debug -it <pod> --image=busybox:1.36 --target=<container>`) rather than `kubectl exec ... /bin/sh`.

---

## Docker Networking Modes

Choosing the wrong network mode either adds unnecessary NAT overhead or strips away port isolation:

| Mode | How It Works | Trade-Off / Best Use Case |
| --- | --- | --- |
| `bridge` (default) | Private virtual Ethernet pair (`veth`) attached to a software bridge + `iptables` NAT masquerade | Standard local/single-host isolation with explicit `-p` port mapping |
| `host` | Shares the host's network namespace directly (zero `veth`/NAT hop) | Highest throughput for L4 proxies or packet inspection; **no port isolation** (two containers cannot bind `:8080`) |
| `none` | Loopback interface only; completely air-gapped | Offline batch computation or untrusted sandbox execution |
| `overlay` | Multi-host virtual network encapsulated over VXLAN tunnels | Cross-node container communication (Swarm/CNI concepts); adds tunnel header overhead requiring proper MTU sizing |

**Tip:** Whenever you encapsulate packets across hosts (`overlay`, GRE, IPsec, WireGuard), account for the extra encapsulation header bytes so you don't hit silent MTU fragmentation and stalled connections.

---

## Summary Checklist

- Containers are isolated Linux processes sharing the host kernel via **Namespaces** (visibility) and **cgroups** (resource limits).
- Always compile Go services with `CGO_ENABLED=0` in a builder stage and copy the binary into `distroless:nonroot` (~15 MB, minimal CVEs, UID non-root).
- Remember `distroless` has no shell—use `kubectl debug` ephemeral containers during incident triage.
- Choose `bridge` for default isolation, `host` only when zero-NAT networking outweighs port isolation, `none` for air-gapped tasks, and `overlay` for multi-host meshes.

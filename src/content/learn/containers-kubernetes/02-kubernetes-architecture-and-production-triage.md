---
id: kubernetes-architecture-production-triage
title: "Kubernetes in production"
description: "The control plane, probes that do not cause outages, memory kills, CPU throttling and rollouts without errors."
track: containers-kubernetes
level: advanced
prerequisites: [docker-internals-multistage-builds]
concepts: [kubernetes, etcd, raft, statefulset, daemonset, networkpolicy, gateway-api, probes, oomkilled, cfs-throttling, pdb, prestop]
tags: [kubernetes, eks, probes, oom, zero-downtime, triage]
order: 2
---

Kubernetes looks intimidating until you reduce it to one sentence: **a set of controllers continuously reconciling actual cluster state toward your declarative desired state.**

Every production incident—from restart storms to mysterious deploy 502s—traces back to violating a handful of invariants inside that reconciliation loop.

## Control Plane vs. Worker Nodes

### Control Plane (The Brain)

- **`kube-apiserver`:** the only component that talks directly to `etcd`; authenticates, authorizes, validates, and serves the REST API.
- **`etcd`:** strongly consistent distributed key-value store backed by **Raft consensus**. Stores the entire cluster state. Always run an odd number of nodes (3 or 5)—if quorum is lost (e.g., 2 of 3 down), writes and scheduling freeze.
- **`kube-scheduler`:** watches unscheduled pods and picks the best worker node based on `requests`, affinity, taints/tolerations, and topology spread.
- **`kube-controller-manager`:** runs reconciliation loops (Deployment, ReplicaSet, Node, Job controllers) that fix drift whenever actual state deviates from desired state.

### Worker Nodes (The Muscle)

- **`kubelet`:** node agent watching pod specs assigned to its node and asking the container runtime to start/stop containers and run probes.
- **`containerd`:** OCI container runtime that pulls images and manages Linux namespaces/cgroups.
- **`kube-proxy`:** maintains Service virtual IP routing rules with `iptables` or `nftables`. Some network plugins, such as Cilium, replace it with eBPF programs.

## Choosing the Right Workload Type & Network Boundaries

- **Deployment:** stateless APIs and workers. Interchangeable pods, rolling updates, and horizontal autoscaling.
- **StatefulSet:** databases, Raft clusters, and Kafka brokers. Provides ordered startup/shutdown, stable DNS identities (`db-0`, `db-1`), and dedicated `PersistentVolumeClaims` (PVCs) that follow each pod across reschedules. Running a database as a Deployment invites split-brain mounts and data loss.
- **DaemonSet:** runs **one pod on every matching node**. Ideal for log shippers, metric collectors, CNI plugins, and node-level IDS/firewall agents.

### NetworkPolicy & Gateway API

- By default in Kubernetes, **every pod can talk to every other pod** (flat network). Apply a **default-deny `NetworkPolicy`** per namespace and explicitly allow only required ingress/egress paths (defense in depth).
- For north-south HTTP/gRPC traffic, prefer the **Gateway API** over legacy `Ingress`: it separates cluster-operator infrastructure (`GatewayClass`/`Gateway`) from application-team routing (`HTTPRoute`/`GRPCRoute`) with standardized canary weights and header matching instead of fragile vendor annotations.

## Startup, Liveness, and Readiness Probes

Each probe answers a **different** question:

1. **Startup Probe:** *"Has this slow-initializing container finished booting yet?"* Delays Liveness/Readiness checks while an app warms a 500 MB snapshot or runs initialization.
2. **Liveness Probe:** *"Is this process internally deadlocked or wedged?"* Failure **kills and restarts** the container.
3. **Readiness Probe:** *"Can this pod serve traffic right now?"* Failure temporarily removes the pod IP from Service/ALB endpoints **without killing it**.

### The Anti-Pattern That Causes Cluster-Wide Outages

**NEVER ping PostgreSQL, Redis, or an external API inside a Liveness Probe.**

Think through what happens during a 5-second database blip:
1. Every healthy Go pod fails its Liveness check because the DB timed out.
2. Kubernetes simultaneously kills and restarts *every* pod in the fleet.
3. Now you have a cold-start stampede: dozens of booting pods hammer the recovering database at once, turning a 5-second hiccup into a 15-minute outage.

Keep **Liveness** strictly local (is the HTTP loop alive and deadlock-free?). Put dependency checks—if needed—in **Readiness** so unhealthy pods stop receiving traffic while surviving long enough to recover automatically.

## Requests, Limits, `OOMKilled` (Exit 137), and CFS Throttling

- **`requests`:** guaranteed floor used by `kube-scheduler` for placement.
- **`limits`:** hard ceiling enforced by Linux **cgroups**.

### Memory Limit → `OOMKilled` (Exit Code 137)

Exit Code `137 = 128 + 9 (SIGKILL)`. When a container reaches `limits.memory` and the kernel can't free enough, it kills a process in the container—no graceful shutdown, no stack trace. For Go services, set **`GOMEMLIMIT` to ~85% of `limits.memory`** so the GC reclaims memory before the kernel intervenes.

### CPU Limit → Linux CFS Throttling

Have you ever seen p99 latency spike to 800 ms while **average node CPU sits at 30%**? That's the Linux scheduler enforcing `limits.cpu`. The feature is called **CFS bandwidth control**, a name that stayed when newer kernels replaced the CFS scheduler itself.

Suppose a pod has `limits.cpu: 500m` (50 ms of CPU quota per 100 ms CFS period). If 4 goroutines run in parallel for 12.5 ms each, the pod burns its entire 50 ms budget in the first **12.5 ms**—and the kernel **freezes the container for the remaining 87.5 ms** of the period. Request latency explodes even though the node has plenty of idle CPU.

Mitigations:
- Inspect `container_cpu_cfs_throttled_periods_total` in Prometheus alongside p99 latency.
- Build with Go 1.25 or later, which sets `GOMAXPROCS` from the container's CPU limit. Older versions start a thread for every core of the node and use up the quota faster.
- Set `requests.cpu` accurately for scheduling/bin-packing and size (or carefully evaluate removing) tight `limits.cpu` for latency-sensitive stateless Go APIs.
- Autoscale horizontally with **HPA** (CPU/RAM) or **KEDA** (Kafka consumer lag, queue depth).

## Eliminating Deploy `502 Bad Gateway` Errors (Zero-Downtime Rollouts)

Why do rolling updates briefly emit 3–4 seconds of `502` errors?

When Kubernetes terminates a pod, **two things happen asynchronously in parallel**:
1. `kubelet` sends `SIGTERM` directly to your container process.
2. The endpoint controller tells `kube-proxy`, CoreDNS, and the cloud Load Balancer (ALB/NLB) to remove that pod IP from rotation.

If your Go server stops accepting connections 2 milliseconds after receiving `SIGTERM`, the Load Balancer is still routing new requests to that IP for another 1–3 seconds—producing `502 Bad Gateway` responses.

### The Complete Zero-Downtime Stack

```yaml
spec:
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1
  template:
    spec:
      terminationGracePeriodSeconds: 35
      containers:
        - name: api
          lifecycle:
            preStop:
              sleep:
                seconds: 5
```

Pair the manifest with:
1. **`lifecycle.preStop` sleep (5s)**, which delays `SIGTERM` while the load balancer catches up. Kubernetes does the waiting, so this works without a shell in the image. On clusters older than 1.30, sleep in the Go signal handler before calling `srv.Shutdown(ctx)`.
2. **`RollingUpdate` with `maxUnavailable: 0`** so capacity never dips during rollouts.
3. **`PodDisruptionBudget` (`minAvailable` / `maxUnavailable`)** to protect availability during node drains and cluster upgrades.
4. **`terminationGracePeriodSeconds` > `preStop` sleep + Go `srv.Shutdown(ctx)` timeout** so Kubernetes doesn't send `SIGKILL` mid-drain.

## Production Triage Sequence

When something breaks in K8s, move methodically from cluster state down to runtime and network:

1. **Pod state & events:** `kubectl get pods -o wide` and `kubectl describe pod <name>` (spot `OOMKilled`, `CrashLoopBackOff`, image pull or probe failures).
2. **Previous container logs:** `kubectl logs <pod> --previous` to read what happened right before a crash.
3. **Resource ceilings:** check pod RSS vs. `limits.memory` and `container_cpu_cfs_throttled_periods_total`.
4. **Runtime profiling:** capture Go `pprof` heap/CPU/goroutine dumps via an internal debug port.
5. **Wire proof:** use `tcpdump` / Wireshark (`tcp.analysis.retransmission`, `tcp.flags.reset == 1`, `dns.flags.rcode != 0`) to separate network drops from application latency.

## Summary Checklist

- Keep `etcd` at an odd count (3/5) for Raft majority quorum.
- Match workload to semantics: Deployment (stateless), StatefulSet (stable DNS + PVC), DaemonSet (1/node).
- Enforce default-deny `NetworkPolicy` and adopt Gateway API over annotation-heavy Ingress.
- Never put external DB/Redis calls in Liveness Probes.
- Watch for Exit Code 137 (`GOMEMLIMIT`) and Linux CFS CPU throttling on latency spikes.
- Guarantee zero-downtime rollouts by delaying shutdown long enough for endpoint propagation, paired with `maxUnavailable: 0`, a PDB, and graceful `SIGTERM` draining.

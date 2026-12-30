export type MindMapPillarId = 'go' | 'db' | 'aws' | 'k8s' | 'sys';

export interface MindMapConcept {
  id: string;
  title: string;
  points: string[];
  trap: string;
  question: string;
  lessonUrl: string;
}

export interface MindMapPillar {
  id: MindMapPillarId;
  title: string;
  short: string;
  color: string;
  side: 'left' | 'right';
  nodes: MindMapConcept[];
}

export interface GlossaryTerm {
  term: string;
  full: string;
  desc: string;
}

export const INTERVIEW_MAP_STORAGE_KEY = 'bishweshwar:learn:interview-map:v1';

export const INTERVIEW_MIND_MAP_PILLARS: MindMapPillar[] = [
  {
    id: 'go',
    title: 'Golang Internals & Concurrency',
    short: 'Golang',
    color: 'var(--accent-primary)',
    side: 'left',
    nodes: [
      {
        id: 'go-receivers',
        title: 'Pointer vs. Value Receivers',
        points: [
          'Value receivers operate on a shallow copy of the struct; pointer receivers (*T) mutate the original instance.',
          'Always use pointer receivers for large structs to avoid copying overhead on every method call.',
          'Any struct containing a sync.Mutex or sync.RWMutex must use pointer receivers. Copying the struct copies the mutex, so each copy locks separately while both still share the same map or slice.',
          'Keep method sets consistent: if one method requires *T, use *T across all methods on that struct.',
        ],
        trap: 'Copying a struct that embeds a sync.Mutex silently breaks mutual exclusion and causes runtime data races. Always run `go vet` in CI to catch lock copies.',
        question:
          'Why does using a value receiver on a struct containing a sync.RWMutex and a map cause a data race even though the method calls Lock()?',
        lessonUrl: '/learn/golang-internals/memory-receivers-and-defer/',
      },
      {
        id: 'go-defer',
        title: 'defer Rules & Loop Traps',
        points: [
          'Deferred calls execute in Last-In, First-Out (LIFO) order when the surrounding function returns—not when a block or loop iteration ends.',
          'Arguments passed to a deferred function are evaluated immediately when the defer statement is reached.',
          'Wrapping a loop body in a helper function ensures file handles, DB rows, and HTTP response bodies close on each iteration.',
        ],
        trap: 'Calling `defer resp.Body.Close()` inside a `for` loop leaks file descriptors until the entire function exits; deferring `mu.Unlock()` inside a loop deadlocks on the second iteration, when it locks the same mutex again.',
        question:
          'What happens if you call `defer resp.Body.Close()` inside a loop making 10,000 HTTP requests, and how do you fix it cleanly?',
        lessonUrl: '/learn/golang-internals/memory-receivers-and-defer/',
      },
      {
        id: 'go-rwmutex',
        title: 'sync.Mutex vs. RWMutex & Sharded Maps',
        points: [
          'Use sync.Mutex for balanced read/write critical sections; consider sync.RWMutex when reads dominate and take a while. For very short reads its extra bookkeeping can make it slower, so measure.',
          'Shard large concurrent maps into N shards (e.g., 32) using `hash/maphash` so background writes or purges lock only 1/N of traffic.',
          'Calling `delete(m, k)` frees references for GC, but Go maps never shrink their table. Rebuild a huge map after a spike to get the memory back.',
        ],
        trap: 'Never mutate a map (even lazy-deleting expired keys) while holding `RLock()`, and never upgrade `RLock()` to `Lock()` without unlocking first—instant deadlock.',
        question:
          'How does sharding a map reduce tail latency during a 2-million-key TTL purge, and why does a Go map retain RAM after `delete()`?',
        lessonUrl: '/learn/golang-internals/concurrency-channels-and-worker-pools/',
      },
      {
        id: 'go-worker-pool',
        title: 'Worker Pools & Channel Lifecycle',
        points: [
          'Only the producer closes the `jobs` channel once all work items are enqueued so workers exit `for job := range jobs` cleanly.',
          'Call `wg.Add(1)` before spawning each worker goroutine, and run `wg.Wait(); close(results)` inside a dedicated coordinator goroutine.',
          'Running the closer in its own goroutine lets the caller drain `results` concurrently, preventing deadlocks when `numJobs > cap(results)`.',
        ],
        trap: 'Closing a shared fan-in channel from individual workers causes `send on closed channel` panics; passing `sync.WaitGroup` by value deadlocks `wg.Wait()` forever.',
        question:
          'Why does moving `wg.Wait(); close(results)` out of a goroutine work when `cap(results) == numJobs` but deadlock immediately when `cap(results) == 1`?',
        lessonUrl: '/learn/golang-internals/concurrency-channels-and-worker-pools/',
      },
      {
        id: 'go-context',
        title: 'Context Cancellation & Zero Leaks',
        points: [
          'Pass `context.Context` as the first parameter across every I/O boundary, producer, and worker goroutine.',
          'Wrap both channel sends and receives in `select { case ch <- val: case <-ctx.Done(): return }` so goroutines never block forever if the caller aborts.',
          'Check for leaks in tests with `go.uber.org/goleak`, or run the code in a `testing/synctest` bubble, which fails if a goroutine never ends.',
        ],
        trap: 'An unbuffered channel send without `<-ctx.Done()` leaks the worker goroutine permanently whenever the consumer returns early on an error or timeout.',
        question:
          'How do you guarantee zero goroutine leaks in a fan-out worker pool when a global 200ms request timeout fires mid-execution?',
        lessonUrl: '/learn/golang-internals/concurrency-channels-and-worker-pools/',
      },
      {
        id: 'go-http',
        title: 'Production HTTP Hardening',
        points: [
          'Never use `http.ListenAndServe()` or `&http.Client{}` defaults in production—neither configures timeouts.',
          'Set explicit `ReadHeaderTimeout`, `ReadTimeout`, `WriteTimeout`, and `IdleTimeout` on `http.Server` to defend against Slowloris attacks.',
          'Tune `http.Transport` (`MaxIdleConnsPerHost`, `IdleConnTimeout`) and always drain and close `resp.Body` to reuse keep-alive TCP sockets.',
        ],
        trap: 'Closing an HTTP/1.1 `resp.Body` without draining it can prevent connection reuse, which exhausts local ports under heavy outbound load.',
        question:
          'Why are Go’s default `http.ListenAndServe` and `http.Client` unsafe in production, and which exact timeouts should you configure?',
        lessonUrl: '/learn/golang-internals/production-hardening-and-profiling/',
      },
      {
        id: 'go-shutdown',
        title: 'Graceful Shutdown',
        points: [
          'Capture `SIGTERM` and `SIGINT` using `signal.NotifyContext(context.Background(), syscall.SIGTERM, syscall.SIGINT)`.',
          'Call `srv.Shutdown(shutdownCtx)` with a bounded deadline to stop accepting new connections while draining in-flight HTTP/gRPC requests.',
          'After the server drains, flush async Kafka/telemetry buffers and close database connection pools cleanly.',
        ],
        trap: 'Calling `srv.Close()` immediately tears down active sockets and drops in-flight client requests instead of draining them gracefully.',
        question:
          'Walk through the exact sequence of steps a Go microservice should execute when it receives `SIGTERM` during a deployment.',
        lessonUrl: '/learn/golang-internals/production-hardening-and-profiling/',
      },
      {
        id: 'go-pprof',
        title: 'Profiling & Container Tuning',
        points: [
          'Expose `net/http/pprof` only on an internal admin port (never public) to capture live CPU, heap (`inuse_space`), and goroutine dumps.',
          'Set `GOMEMLIMIT` to ~85% of the container memory limit so Go’s GC runs proactively before the Linux kernel OOMKills the pod.',
          'Always inspect wrapped (`%w`) errors with `errors.Is` and `errors.As` instead of direct `==` comparisons.',
        ],
        trap: 'Importing `_ "net/http/pprof"` registers debug handlers on `http.DefaultServeMux`—using the default mux for public routes accidentally exposes profiling endpoints.',
        question:
          'How does `GOMEMLIMIT` prevent Exit Code 137 restarts in containerized Go services, and how do you safely expose `pprof`?',
        lessonUrl: '/learn/golang-internals/production-hardening-and-profiling/',
      },
    ],
  },
  {
    id: 'db',
    title: 'Databases & Persistence',
    short: 'Databases',
    color: 'var(--accent-emerald)',
    side: 'left',
    nodes: [
      {
        id: 'db-wal',
        title: 'ACID & Write-Ahead Log (WAL)',
        points: [
          'ACID guarantees Atomicity, Consistency, Isolation, and Durability across concurrent transactions.',
          'Relational databases record every change in the Write-Ahead Log (WAL) and flush it to disk at commit. The changed table pages are written later.',
          'Sequential appends keep commits fast, and replaying the log after a crash restores every committed transaction.',
        ],
        trap: 'Turning off `synchronous_commit` boosts throughput but risks losing the last few milliseconds of committed writes during a sudden primary crash.',
        question: 'Why does PostgreSQL write to the WAL before updating actual table pages on disk?',
        lessonUrl: '/learn/databases/indexes-b-trees-and-lsm-trees/',
      },
      {
        id: 'db-mvcc',
        title: 'MVCC & Vacuum',
        points: [
          'Multi-Version Concurrency Control stores row version metadata (`xmin`/`xmax`) so each transaction reads a consistent snapshot.',
          'Readers never block writers and writers never block readers, dramatically improving concurrency.',
          'Background `VACUUM` reclaims dead tuples left behind by updates and deletes.',
        ],
        trap: 'If `autovacuum` cannot keep up with heavy `UPDATE` churn, table bloat degrades query latency and risks transaction ID wraparound.',
        question:
          'How does MVCC allow concurrent reads and writes without locking, and what maintenance overhead does it introduce?',
        lessonUrl: '/learn/databases/indexes-b-trees-and-lsm-trees/',
      },
      {
        id: 'db-btree',
        title: 'B+ Tree & Composite Indexing',
        points: [
          'B+ Tree indexes keep sorted keys in balanced pages for O(log N) point lookups and fast range scans.',
          'Composite indexes follow the Leftmost-Prefix Rule: an index on `(tenant_id, severity, created_at)` speeds up `tenant_id` queries, but not `severity` alone.',
          'Every index accelerates reads at the expense of extra disk/RAM and slower `INSERT`/`UPDATE` writes.',
        ],
        trap: 'Adding too many secondary indexes on a write-heavy table tanks write throughput because every index must be updated on each row mutation.',
        question:
          "Given a composite index on `(tenant_id, domain, created_at)`, why will `WHERE domain = 'example.com'` still perform a slow scan?",
        lessonUrl: '/learn/databases/indexes-b-trees-and-lsm-trees/',
      },
      {
        id: 'db-pagination',
        title: 'Keyset (Cursor) vs. OFFSET Pagination',
        points: [
          '`OFFSET 200000 LIMIT 50` forces the database to scan and discard 200,000 rows before returning 50.',
          'Keyset pagination (`WHERE id > $cursor ORDER BY id LIMIT 50`) jumps straight to the next page via the index in O(log N).',
          'Keyset pagination stays stable even when new rows are inserted concurrently.',
        ],
        trap: 'Using `OFFSET` on live event tables causes duplicate or skipped records whenever new rows arrive while a user pages forward.',
        question:
          'Why does deep `OFFSET` pagination degrade linearly with page number, and how does keyset pagination fix both performance and consistency?',
        lessonUrl: '/learn/apis/idempotency-and-api-versioning/',
      },
      {
        id: 'db-lsm',
        title: 'LSM Trees & NoSQL',
        points: [
          'LSM-Tree databases (Cassandra, ScyllaDB, RocksDB) buffer writes in an in-memory MemTable + append-only WAL.',
          'When full, MemTables flush sequentially to disk as immutable Sorted String Tables (SSTables), converting random I/O into sequential I/O.',
          'Ideal for massive write-heavy telemetry, time-series logs, and horizontally sharded key-value lookups.',
        ],
        trap: 'Background SSTable compaction can cause read and I/O spikes if Bloom filters and compaction strategies are not tuned.',
        question:
          'Why do LSM-Tree databases outperform B+ Tree databases on write-heavy security and telemetry ingestion pipelines?',
        lessonUrl: '/learn/databases/indexes-b-trees-and-lsm-trees/',
      },
      {
        id: 'db-redis',
        title: 'Redis Patterns',
        points: [
          'In-memory data structures deliver sub-millisecond reads/writes with native key TTL expiration.',
          'Use single atomic commands like `SET alert:{id}:{type} 1 EX 300 NX` for distributed alert deduplication and idempotency.',
          'Ideal for hot lookup caches, distributed rate limiters, and short-lived session state.',
        ],
        trap: 'Performing a separate `GET` followed by `SET` is not atomic—under concurrent workers, race conditions allow duplicate alerts or bypassed rate limits.',
        question:
          'How does `SET key 1 EX 300 NX` prevent race conditions in distributed alert deduplication compared to `GET` + `SET`?',
        lessonUrl: '/learn/caching/caching-topologies-and-eviction/',
      },
      {
        id: 'db-cache',
        title: 'Cache-Aside, Hot Keys & Stampedes',
        points: [
          'Cache-Aside: check Redis first; on a miss, query the DB and populate Redis with a TTL.',
          'Add random jitter to TTLs so thousands of keys do not expire on the exact same second.',
          'Use Go’s `singleflight` to coalesce concurrent cache misses into one DB query, and add a short L1 in-memory pod cache for super hot keys.',
        ],
        trap: 'When a super hot key expires under heavy traffic, thousands of simultaneous misses can slam the primary DB at once (Cache Stampede).',
        question:
          'What is a Cache Stampede, and which three techniques together prevent it in a high-throughput Go service?',
        lessonUrl: '/learn/caching/thundering-herd-and-stampede-prevention/',
      },
      {
        id: 'db-raft',
        title: 'Multi-Cluster Replication & Raft',
        points: [
          'Active-Passive (Primary + Cross-Region Read Replicas) avoids write conflicts with fast local reads, trading off slight replication lag (RPO) and failover time (RTO).',
          'Active-Active accepts writes in every region for low global latency, but requires conflict resolution like Last-Write-Wins (LWW) or CRDTs.',
          'Raft consensus (etcd, CockroachDB) elects a single Leader and commits writes only after a Majority Quorum (2/3 or 3/5) persists to disk.',
        ],
        trap: 'LWW can silently overwrite concurrent updates due to clock skew, while cross-region Raft adds inter-region network RTT to every single write.',
        question:
          'Compare Active-Passive, Active-Active with LWW, and Raft consensus in terms of write latency, conflict handling, and failover.',
        lessonUrl: '/learn/distributed-systems/consensus-raft-paxos/',
      },
    ],
  },
  {
    id: 'aws',
    title: 'AWS Cloud & Networking',
    short: 'AWS',
    color: 'var(--accent-amber)',
    side: 'right',
    nodes: [
      {
        id: 'aws-vpc',
        title: 'VPC Public vs. Private Subnets',
        points: [
          'The only technical distinction is the Route Table: Public Subnets route `0.0.0.0/0` to an Internet Gateway (IGW).',
          'Private Subnets route `0.0.0.0/0` to a NAT Gateway in a public subnet for outbound-only internet calls (e.g., third-party APIs).',
          'Place Load Balancers and NAT Gateways in public subnets; keep Kubernetes worker nodes and databases strictly in private subnets.',
        ],
        trap: 'Deploying only one NAT Gateway in a single AZ creates a cross-AZ data transfer bill and a single point of failure for outbound traffic.',
        question:
          'How does a microservice running in an AWS private subnet securely call an external HTTPS API without exposing itself to inbound internet traffic?',
        lessonUrl: '/learn/cloud/cloud-primitives-and-cost-optimization/',
      },
      {
        id: 'aws-vpce',
        title: 'VPC Endpoints',
        points: [
          'VPC Gateway Endpoints (S3 and DynamoDB) route traffic 100% over AWS’s private backbone at $0 hourly and $0 per-GB processing cost.',
          'VPC Interface Endpoints (AWS PrivateLink) provide private ENI access to other AWS or third-party services for an hourly + per-GB fee.',
          'Eliminates public internet exposure and slashes NAT Gateway data-processing bills for large S3 snapshot reads.',
        ],
        trap: 'Routing heavy S3 downloads through a NAT Gateway instead of a free VPC Gateway Endpoint can silently inflate monthly AWS networking bills.',
        question:
          'When should you choose a VPC Gateway Endpoint over an Interface Endpoint (PrivateLink) for accessing S3 from private EKS pods?',
        lessonUrl: '/learn/cloud/cloud-primitives-and-cost-optimization/',
      },
      {
        id: 'aws-sg-nacl',
        title: 'Security Groups vs. NACLs',
        points: [
          'Security Groups (SGs) attach to instances/ENIs/pods, are stateful (return traffic is auto-allowed), and support Allow rules only.',
          'Network ACLs (NACLs) wrap entire subnets, are stateless (must explicitly allow inbound + outbound ephemeral ports 1024–65535), and support Allow + Deny rules.',
          'Use SGs for least-privilege microservice rules and NACLs for emergency subnet-level IP/CIDR blocklisting.',
        ],
        trap: 'Adding a custom NACL rule without allowing outbound ephemeral ports `1024–65535` silently drops all return TCP/HTTPS responses.',
        question:
          'Explain three key differences between AWS Security Groups and NACLs, and why stateless NACLs can break return traffic.',
        lessonUrl: '/learn/cloud/cloud-primitives-and-cost-optimization/',
      },
      {
        id: 'aws-lb',
        title: 'ALB (L7) vs. NLB (L4)',
        points: [
          'ALB operates at Layer 7 (HTTP/HTTPS/gRPC): supports path/host routing, TLS termination, and native AWS WAF attachment.',
          'NLB operates at Layer 4 (TCP/UDP/TLS): delivers ultra-low latency, static Elastic IPs, and client source IP preservation.',
          'Use ALB for REST/gRPC APIs and NLB for raw DNS (UDP/53), VPN/WireGuard tunnels, and high-throughput L4 proxies.',
        ],
        trap: 'AWS WAF cannot attach directly to an NLB, and ALB cannot route raw UDP or non-HTTP TCP protocols.',
        question: 'When would you place an NLB instead of an ALB in front of a cloud backend service?',
        lessonUrl: '/learn/networking/transport-protocols-tcp-udp/',
      },
      {
        id: 'aws-iam',
        title: 'IAM Least Privilege on K8s',
        points: [
          'Never embed static AWS access keys in containers or let pods inherit broad EC2 worker node IAM roles.',
          'Bind a narrowly scoped IAM role to each Kubernetes ServiceAccount using EKS Pod Identity (modern default) or IRSA (OIDC federation).',
          'Grants short-lived, automatically rotated credentials per workload.',
        ],
        trap: 'If pods share the underlying EC2 node IAM role, a single compromised container can access every S3 bucket or secret used by co-located pods.',
        question:
          'Why is using EKS Pod Identity or IRSA strictly better than granting S3 permissions to the EKS worker node IAM role?',
        lessonUrl: '/learn/security/zero-trust-architecture-and-mtls/',
      },
      {
        id: 'aws-msg',
        title: 'Messaging & Async Decoupling',
        points: [
          'Kafka / Amazon MSK excels at high-throughput ordered event streams, replayability, and multiple independent consumer groups.',
          'SQS / SNS provide serverless point-to-point queuing and fan-out pub/sub with minimal operational overhead.',
          'Always attach a Dead-Letter Queue (DLQ) so poison messages failing retries never block healthy partitions.',
        ],
        trap: 'Choosing a low-cardinality Kafka partition key creates hot partitions that bottleneck throughput even when you add more consumer pods.',
        question: 'How do you choose between Kafka/MSK and SQS/SNS, and what role does a Dead-Letter Queue play?',
        lessonUrl: '/learn/messaging/queue-backpressure-and-lag/',
      },
      {
        id: 'aws-edge',
        title: 'Global Routing & Edge Delivery',
        points: [
          'Route 53 latency-based routing with active health checks steers global clients to the closest healthy AWS region.',
          'CloudFront CDN caches static assets and compressed snapshot files at edge PoPs, shielding origin APIs from traffic spikes.',
          'Versioned S3 snapshots allow instant, safe rollbacks if a bad configuration or rule bundle ships.',
        ],
        trap: 'Setting excessively long DNS TTLs in Route 53 delays regional failover when an entire region degrades.',
        question:
          'How do Route 53, CloudFront, and versioned S3 buckets work together to serve millions of globally distributed clients?',
        lessonUrl: '/learn/cloud/multi-region-disaster-recovery/',
      },
      {
        id: 'aws-sec',
        title: 'Encryption & Secrets',
        points: [
          'Encrypt data at rest in S3, RDS, EBS, and DynamoDB using AWS KMS (envelope encryption with customer-managed keys).',
          'Enforce TLS 1.3 in transit externally and mTLS for zero-trust service-to-service or device-to-cloud authentication.',
          'Store database credentials and third-party API keys in AWS Secrets Manager with automated rotation.',
        ],
        trap: 'Baking secrets into Docker images or plain Kubernetes ConfigMaps exposes credentials in CI logs, registries, and etcd backups.',
        question:
          'How do you manage encryption at rest, encryption in transit, and secret rotation for a cloud microservice on AWS?',
        lessonUrl: '/learn/security/zero-trust-architecture-and-mtls/',
      },
    ],
  },
  {
    id: 'k8s',
    title: 'Docker & Kubernetes',
    short: 'Docker & K8s',
    color: 'var(--accent-purple)',
    side: 'right',
    nodes: [
      {
        id: 'k8s-containers',
        title: 'Containers vs. VMs',
        points: [
          'VMs virtualize hardware and run a full Guest OS + kernel (heavy, slow boot); containers are isolated Linux processes sharing the host kernel.',
          'Linux Namespaces isolate what a process can see (PID, network, mount, UTS, IPC).',
          'Linux cgroups enforce hard resource ceilings on CPU, memory, and disk I/O.',
        ],
        trap: 'Because containers share the host kernel, running containers as `root` with privileged capabilities risks full host breakout.',
        question:
          'What exact Linux kernel primitives make containers possible, and why are containers faster to start than VMs?',
        lessonUrl: '/learn/containers-kubernetes/docker-internals-and-multistage-builds/',
      },
      {
        id: 'k8s-dockerfile',
        title: 'Multi-Stage Go Dockerfiles',
        points: [
          'Stage 1 (`golang` builder) compiles a static binary using `CGO_ENABLED=0 GOOS=linux go build`.',
          'Stage 2 copies only the compiled binary into `gcr.io/distroless/static:nonroot` (or minimal `alpine`).',
          'Shrinks image size from ~800 MB to ~15 MB, accelerates K8s pod pulls, and removes the shell and packages that most image CVEs come from.',
        ],
        trap: 'Multi-stage builds shrink image size on disk and attack surface—not runtime RAM—and `distroless` has no shell (use `kubectl debug` ephemeral containers).',
        question:
          'Why do production Go services use multi-stage Dockerfiles with `distroless:nonroot` instead of shipping the `golang` base image?',
        lessonUrl: '/learn/containers-kubernetes/docker-internals-and-multistage-builds/',
      },
      {
        id: 'k8s-dockernet',
        title: 'Docker Networking Modes',
        points: [
          '`bridge` (default): private virtual switch + iptables NAT masquerade with explicit port mapping.',
          '`host`: shares host network stack directly with zero NAT overhead—ideal for high-throughput packet inspection.',
          '`none`: air-gapped sandbox with no network interface; `overlay`: multi-host VXLAN tunneling.',
        ],
        trap: 'Using `host` networking removes port isolation, so two containers on the same node cannot bind to the same port.',
        question:
          'Compare Docker `bridge`, `host`, and `overlay` networking modes and when you would choose `host` mode.',
        lessonUrl: '/learn/containers-kubernetes/docker-internals-and-multistage-builds/',
      },
      {
        id: 'k8s-arch',
        title: 'K8s Control Plane & Worker Nodes',
        points: [
          'Control Plane: `kube-apiserver` (front door), `etcd` (Raft-backed cluster state), `kube-scheduler` (pod placement), `controller-manager` (reconciliation).',
          'Worker Nodes: `kubelet` (node agent), `kube-proxy` (service routing with iptables or nftables; Cilium can replace it with eBPF), and container runtime (`containerd`).',
          'Kubernetes continuously reconciles actual cluster state toward your declarative desired state.',
        ],
        trap: 'If `etcd` loses majority quorum (e.g., 2 of 3 nodes down), the control plane cannot schedule pods or accept writes—always run odd-numbered `etcd` nodes.',
        question:
          'Walk through what happens across the Control Plane and Worker Nodes from the moment you run `kubectl apply`.',
        lessonUrl: '/learn/containers-kubernetes/kubernetes-architecture-and-production-triage/',
      },
      {
        id: 'k8s-workloads',
        title: 'Workload Types',
        points: [
          'Deployment: stateless APIs and workers with rolling updates, self-healing, and horizontal scaling.',
          'StatefulSet: databases and brokers requiring ordered startup, stable DNS (`db-0`), and dedicated PersistentVolumeClaims (PVCs).',
          'DaemonSet: runs one pod on every matching node, which suits for log shippers, metrics collectors, and IDS/firewall agents.',
        ],
        trap: 'Running a stateful database as a Deployment causes split-brain volume mounts or data loss when pods reschedule across nodes.',
        question: 'When would you choose a Deployment vs. a StatefulSet vs. a DaemonSet in a cloud platform?',
        lessonUrl: '/learn/containers-kubernetes/kubernetes-architecture-and-production-triage/',
      },
      {
        id: 'k8s-probes',
        title: 'Startup, Liveness & Readiness Probes',
        points: [
          'Startup Probe gives slow-initializing apps (e.g., loading a 500 MB cache) extra time before liveness checks begin.',
          'Liveness Probe detects deadlocks and restarts the container when it fails.',
          'Readiness Probe temporarily removes overloaded or draining pods from Service/ALB endpoints without killing them.',
        ],
        trap: 'Never check a database or Redis in a Liveness Probe. A short database outage would make Kubernetes restart every healthy pod.',
        question:
          'Why is putting a PostgreSQL health check inside a Kubernetes Liveness Probe a dangerous production anti-pattern?',
        lessonUrl: '/learn/containers-kubernetes/kubernetes-architecture-and-production-triage/',
      },
      {
        id: 'k8s-limits',
        title: 'Requests, Limits, OOMKilled & CFS',
        points: [
          '`requests` reserve guaranteed CPU/RAM for scheduling; `limits` enforce hard ceilings via cgroups.',
          'Exceeding memory limit triggers an instant Linux kernel OOMKill (Exit Code 137); exceeding CPU limit triggers CFS CPU throttling.',
          'Use HPA (CPU/memory) or KEDA (Kafka lag / queue depth) to autoscale replicas smoothly.',
        ],
        trap: 'Average node CPU can look completely healthy (30%) while tight pod CPU limits cause severe Linux CFS throttling and p99 latency spikes.',
        question:
          'How can a Kubernetes pod suffer 800ms p99 latency spikes when average node CPU is only 30%, and what does Exit Code 137 mean?',
        lessonUrl: '/learn/containers-kubernetes/kubernetes-architecture-and-production-triage/',
      },
      {
        id: 'k8s-rollouts',
        title: 'Zero-Downtime Rollouts',
        points: [
          'During pod termination, `kubelet` sends `SIGTERM` in parallel with ALB/`kube-proxy` removing the pod IP—causing brief 502 errors if the app exits immediately.',
          'Add a K8s `lifecycle.preStop` hook (`sleep 5`), `RollingUpdate` (`maxUnavailable: 0`), and a `PodDisruptionBudget` (PDB).',
          'Pair with Go `SIGTERM` handling and `srv.Shutdown(ctx)` so in-flight requests finish cleanly.',
        ],
        trap: 'If `terminationGracePeriodSeconds` is shorter than `preStop` sleep + app shutdown timeout, Kubernetes sends `SIGKILL` mid-drain.',
        question:
          'Why do deployments sometimes trigger 3–4 seconds of `502 Bad Gateway` errors, and what K8s + Go fixes make rollouts zero-downtime?',
        lessonUrl: '/learn/containers-kubernetes/kubernetes-architecture-and-production-triage/',
      },
    ],
  },
  {
    id: 'sys',
    title: 'System Design & Security',
    short: 'System Design',
    color: 'var(--accent-rose)',
    side: 'right',
    nodes: [
      {
        id: 'sys-4step',
        title: '4-Step HLD Framework',
        points: [
          '1. Clarify scope: functional requirements, read/write ratio, latency targets, and Availability vs. Consistency trade-offs.',
          '2. Design the Write Path: ingestion, validation, buffering, and durable persistence.',
          '3. Design the Read Path: caching tiers, indexing, CDN, and low-latency serving.',
          '4. Harden for Failure & Security: multi-region failover, rate limits, auth, and observability.',
        ],
        trap: 'Jumping straight into drawing boxes without clarifying read/write ratio and consistency leads to over-engineered or mismatched storage choices.',
        question: 'What four structured steps should you walk through at the start of any High-Level Design interview?',
        lessonUrl: '/learn/hld/end-to-end-hld-framework/',
      },
      {
        id: 'sys-stateless',
        title: 'Stateless Scaling & Load Balancing',
        points: [
          'Horizontal scaling behind a Load Balancer requires app servers to remain strictly stateless.',
          'Never store user sessions, rate-limit counters, or uploaded files inside local pod RAM or disk.',
          'Externalize shared state to Redis, SQL/NoSQL databases, or S3 so any pod can serve any request.',
        ],
        trap: 'Keeping an in-memory rate-limit map inside 5 scaled pods lets an attacker send 5x the intended quota across the load balancer.',
        question:
          'Why does an in-memory Go rate limiter break the moment you scale from 1 pod to 5 pods behind a Load Balancer?',
        lessonUrl: '/learn/scalability/horizontal-scaling-and-bottlenecks/',
      },
      {
        id: 'sys-readheavy',
        title: 'Read-Heavy Lookup Architecture',
        points: [
          'Serve millions of sub-20ms lookups via Route 53 -> ALB/NLB -> Stateless Go Pods -> L1 Sharded RWMutex Cache -> L2 Redis + `singleflight` -> DB.',
          'Protect downstream DBs with circuit breakers and rate limits if Redis degrades.',
          'Defend against bad upstream feeds using a Protected Allowlist, 1% canary rollouts, versioned S3 rollbacks, and Fail-Open defaults.',
        ],
        trap: 'Failing closed on a cloud outage in consumer DNS filtering cuts off customer internet—prefer failing open, with a cache at the edge.',
        question:
          'How do you protect a read-heavy global lookup service from both a Redis outage and a corrupted third-party blocklist feed?',
        lessonUrl: '/learn/caching/thundering-herd-and-stampede-prevention/',
      },
      {
        id: 'sys-writeheavy',
        title: 'Write-Heavy Telemetry Pipeline',
        points: [
          'Edge devices micro-batch low-severity logs (sending CRITICAL alerts immediately) -> ALB -> Go API returning `202 Accepted`.',
          'Publish to Kafka partitioned by `device_id` to guarantee per-device event ordering for stateful anomaly detection.',
          'Fan out to Consumer Group A (Redis dedup + real-time alerts) and Consumer Group B (batch writes to LSM DB + S3 archive + DLQ).',
        ],
        trap: 'Writing high-volume telemetry synchronously into PostgreSQL melts the database during DDoS or botnet spikes.',
        question:
          'Why is `device_id` an effective Kafka partition key for security telemetry, and why should ingestion APIs return `202 Accepted`?',
        lessonUrl: '/learn/messaging/queue-backpressure-and-lag/',
      },
      {
        id: 'sys-ratelimit',
        title: 'Distributed Rate Limiting & Alert Dedup',
        points: [
          'Enforce Token Bucket (allows short bursts, caps steady rate) or Sliding Window rate limits in Redis or at the API Gateway/WAF.',
          'Reject excess traffic fast with `HTTP 429 Too Many Requests` to protect healthy tenants from noisy neighbors.',
          'Deduplicate alert storms with Redis `SET alert:{device}:{type} 1 EX 300 NX` so a 50k-packet scan sends 1 notification per cooldown window.',
        ],
        trap: 'Without alert deduplication, a single port scan or DDoS burst can exhaust push-notification quotas and flood customer devices.',
        question:
          'How do Token Bucket rate limiting and Redis `SET NX EX` alert deduplication protect backend systems during traffic bursts?',
        lessonUrl: '/learn/case-studies/distributed-rate-limiter/',
      },
      {
        id: 'sys-fw-waf',
        title: 'Firewall vs. WAF vs. Proxy',
        points: [
          'Network Firewall: filters L3/L4 traffic based on IP addresses, ports, protocols, and stateful connection tracking.',
          'WAF (Web Application Firewall): inspects L7 HTTP/HTTPS payloads to block SQLi, XSS, bot floods, and API abuse.',
          'Reverse/Forward Proxy: terminates and mediates connections between clients and upstream servers for TLS, routing, or caching.',
        ],
        trap: 'Relying only on an L3/L4 firewall leaves port 443 wide open to L7 application exploits like SQL injection and credential stuffing.',
        question:
          'What layer of the OSI model do a Firewall, a WAF, and a Reverse Proxy each operate on, and what threats does each stop?',
        lessonUrl: '/learn/networking/transport-protocols-tcp-udp/',
      },
      {
        id: 'sys-ids-tunnel',
        title: 'IDS vs. IPS, DPI & Tunneling',
        points: [
          'IDS passively inspects mirrored traffic and alerts; IPS sits inline and actively drops malicious packets.',
          'DPI inspects beyond packet headers into L7 payloads (or TLS SNI/metadata when traffic is encrypted).',
          'Tunnels (IPsec, WireGuard, GRE) encapsulate packets securely; NAT statefully maps IPv4 ports while NPTv6 statelessly translates only the 64-bit IPv6 prefix.',
        ],
        trap: 'Tunnel encapsulation adds header bytes—forgetting to adjust MTU/MSS causes silent packet fragmentation and mysterious connection hangs.',
        question:
          'What is the operational risk of deploying IPS inline compared to IDS, and why does MTU matter in VPN/GRE tunneling?',
        lessonUrl: '/learn/networking/dns-and-tls-handshake/',
      },
      {
        id: 'sys-triage',
        title: 'Cross-Layer Production Triage',
        points: [
          'Start from symptoms & blast radius (p99 latency, 5xx rate, RSS, CPU throttling) using correlated `request_id` logs and RED metrics.',
          'Isolate the failing layer: Kubernetes (`kubectl describe`, `logs --previous`), Go runtime (`pprof` CPU/heap/goroutines), or DB (`EXPLAIN`, pool waits).',
          'Use `tcpdump` / Wireshark (`tcp.analysis.retransmission`, `tcp.flags.reset == 1`, `dns.flags.rcode != 0`) to prove network vs. application bottlenecks.',
        ],
        trap: 'Guessing optimizations before profiling wastes incident time—always prove whether latency is network, kernel/cgroup, Go runtime, or DB first.',
        question:
          'If Wireshark shows a fast TCP handshake and HTTP request delivery followed by a 2-second silence before the response, which layer do you debug next?',
        lessonUrl: '/learn/observability/metrics-logs-traces-three-pillars/',
      },
    ],
  },
];

export const INTERVIEW_GLOSSARY: GlossaryTerm[] = [
  {
    term: 'SQL',
    full: 'Structured Query Language',
    desc: 'Relational database query language with strict schemas and ACID transactions.',
  },
  {
    term: 'WAL',
    full: 'Write-Ahead Log',
    desc: 'Sequential append-only disk log written before updating DB pages for crash durability.',
  },
  {
    term: 'MVCC',
    full: 'Multi-Version Concurrency Control',
    desc: 'Stores row snapshots so readers never block writers and writers never block readers.',
  },
  {
    term: 'LSM',
    full: 'Log-Structured Merge-Tree',
    desc: 'Write-optimized storage engine (MemTable + WAL + SSTables) used by Cassandra and RocksDB.',
  },
  {
    term: 'LWW',
    full: 'Last-Write-Wins',
    desc: 'Conflict resolution strategy where the latest timestamp overwrites concurrent writes.',
  },
  {
    term: 'Raft',
    full: 'Raft Consensus Algorithm',
    desc: 'Leader-based consensus requiring a majority quorum for strongly consistent writes (etcd, CockroachDB).',
  },
  {
    term: 'RPO',
    full: 'Recovery Point Objective',
    desc: 'Maximum acceptable data loss measured in time during a disaster.',
  },
  {
    term: 'RTO',
    full: 'Recovery Time Objective',
    desc: 'Maximum acceptable downtime before a service must be restored.',
  },
  { term: 'VPC', full: 'Virtual Private Cloud', desc: 'Isolated virtual network environment inside AWS.' },
  {
    term: 'IGW',
    full: 'Internet Gateway',
    desc: 'Horizontally scaled gateway connecting a Public Subnet to the internet.',
  },
  {
    term: 'NAT',
    full: 'Network Address Translation',
    desc: 'Translates private IPs to public IPs so private subnets can make outbound internet calls.',
  },
  {
    term: 'SG',
    full: 'Security Group',
    desc: 'Stateful, allow-only firewall attached to an instance, ENI, or load balancer.',
  },
  {
    term: 'NACL',
    full: 'Network Access Control List',
    desc: 'Stateless, allow+deny firewall evaluated in order at the subnet boundary.',
  },
  {
    term: 'ALB',
    full: 'Application Load Balancer',
    desc: 'Layer 7 HTTP/HTTPS/gRPC load balancer with path routing, TLS termination, and WAF support.',
  },
  {
    term: 'NLB',
    full: 'Network Load Balancer',
    desc: 'Layer 4 TCP/UDP ultra-low-latency load balancer preserving client IPs and static IPs.',
  },
  {
    term: 'WAF',
    full: 'Web Application Firewall',
    desc: 'Layer 7 firewall filtering SQLi, XSS, bot traffic, and HTTP rate floods.',
  },
  {
    term: 'IRSA',
    full: 'IAM Roles for Service Accounts',
    desc: 'OIDC-based mechanism granting Kubernetes pods least-privilege AWS IAM roles.',
  },
  {
    term: 'cgroups',
    full: 'Linux Control Groups',
    desc: 'Kernel mechanism limiting and accounting container CPU, memory, and I/O usage.',
  },
  {
    term: 'CFS',
    full: 'Completely Fair Scheduler',
    desc: 'Former default Linux scheduler. Its bandwidth control still throttles containers that use up their CPU quota.',
  },
  {
    term: 'OOM',
    full: 'Out Of Memory (Exit 137)',
    desc: 'The kernel kills a process when its container reaches the memory limit and nothing more can be freed.',
  },
  {
    term: 'PVC',
    full: 'PersistentVolumeClaim',
    desc: 'Kubernetes request for durable storage attached to StatefulSet pods.',
  },
  {
    term: 'HPA',
    full: 'Horizontal Pod Autoscaler',
    desc: 'Automatically scales pod replica counts based on CPU, memory, or custom metrics.',
  },
  {
    term: 'PDB',
    full: 'PodDisruptionBudget',
    desc: 'Minimum number of pods Kubernetes must keep available during voluntary disruptions.',
  },
  {
    term: 'IDS',
    full: 'Intrusion Detection System',
    desc: 'Passively monitors copied network traffic and raises security alerts.',
  },
  {
    term: 'IPS',
    full: 'Intrusion Prevention System',
    desc: 'Sits inline in the network path and actively drops malicious packets.',
  },
  {
    term: 'DPI',
    full: 'Deep Packet Inspection',
    desc: 'Inspects packet payloads beyond L3/L4 headers to classify protocols and threats.',
  },
  {
    term: 'mTLS',
    full: 'Mutual TLS',
    desc: 'Two-way TLS where both client and server verify cryptographic certificates.',
  },
  {
    term: 'MTU',
    full: 'Maximum Transmission Unit',
    desc: 'Largest packet size transmittable without fragmentation—critical in VPN/GRE tunnels.',
  },
  {
    term: 'GMP',
    full: 'Goroutine, Machine, Processor',
    desc: 'Go’s M:N runtime scheduler multiplexing goroutines onto OS threads.',
  },
  {
    term: 'pprof',
    full: 'Go Performance Profiler',
    desc: 'Built-in Go profiling tool for live CPU, heap allocation, and goroutine inspection.',
  },
];

export const TOTAL_MIND_MAP_CONCEPTS = INTERVIEW_MIND_MAP_PILLARS.reduce((sum, pillar) => sum + pillar.nodes.length, 0);

# Kubernetes Interface

A local web UI for reading a cluster and making the handful of changes you actually make by
hand: editing Secrets as plain text, restarting exactly the workloads that consume them, and
rolling a bad deploy back - instead of stringing together
`kubectl get secret -o jsonpath | base64 -d`, re-encoding by hand, and remembering what to
`kubectl rollout restart`.

Built with SvelteKit remote functions. All cluster access happens server-side.

## Security

**This app carries your kubeconfig credentials and has no authentication of its own.** Anything
that can reach its port can read and write every secret in the configured clusters.

- The dev server binds to `127.0.0.1` only. Keep it that way.
- Serve the production build the same way: `HOST=127.0.0.1 node build`.
- Do not put it behind a tunnel, reverse proxy, or `0.0.0.0` bind.

## Setup

```sh
npm install
cp .env.example .env   # then point the paths at your kubeconfigs
npm run dev            # http://127.0.0.1:5173
```

### Configuration

Each `KUBECONFIG_<ENV>` variable defines one switchable environment. The suffix becomes its
label in the UI switcher.

```env
KUBECONFIG_DEV=~/.kube/test.yaml
KUBECONFIG_PROD=~/.kube/prod.yaml

PROTECTED_ENVS=PROD    # loud red banner + red confirm buttons for these
DEFAULT_ENV=DEV        # which one to open on first load
```

A plain `KUBECONFIG` (colon-separated paths allowed) is honoured as a fallback when no
`KUBECONFIG_<ENV>` variables are set, falling back in turn to `~/.kube/config`.

Optional:

| Variable               | Default                            | Purpose                                                                       |
| ---------------------- | ---------------------------------- | ----------------------------------------------------------------------------- |
| `KUBE_TIMEOUT_MS`      | `15000`                            | Per-request timeout. Exceeding it returns a 504 rather than hanging the page. |
| `PROMETHEUS_NAMESPACE` | `monitoring`                       | Where to find Prometheus for the metrics charts.                              |
| `PROMETHEUS_SERVICE`   | `kube-prometheus-stack-prometheus` |                                                                               |
| `PROMETHEUS_PORT`      | `9090`                             |                                                                               |

Each kubeconfig file is loaded into its **own** `KubeConfig` instance and they are never merged.
`@kubernetes/client-node` caches credentials keyed on the kubeconfig _username_, so merging two
configs that both use `kubernetes-admin` can serve one cluster's credentials to the other.

## What it does

### Dashboard

The landing page. Seven cards - nodes, namespaces, pods, deployments, stateful sets, daemon
sets, warnings - each showing healthy-out-of-total and linking through to its list.

Below them, every event in the cluster in one table, filterable by type (warnings only, normal
only, or all) and by namespace, with each row linking to the object it concerns. Kubernetes
discards events after about an hour, so this is a view of _now_, not a log.

### Cluster

**Namespaces** - active namespaces with their labels and age. Create and delete are available;
deleting asks you to type the namespace name back, and is refused outright for `default`,
`kube-system`, `kube-public`, and `kube-node-lease`.

**Nodes** - CPU and memory usage, status, addresses, kubelet version. The detail page adds
uptime, core count, pod usage, disk usage, resource allocation, system info, conditions,
taints, and the pods scheduled there.

### Workloads

**Deployments**, **Stateful Sets**, and **Daemon Sets** each get a list and a detail page with
overview, conditions, pods, container spec, revision history, and events. Stateful sets also
show volume claim templates; daemon sets show tolerations and node selectors.

**Pods** - status, ready count, restarts, IP, node, age. The detail page adds containers with
their state and probes, conditions, tolerations, and events.

Namespace, node, and pod names are links throughout, so you can move between the three views
without going back to a list.

### Secrets

**Browse** - secrets within a namespace. The list shows key names and sizes but never values.
Helm release blobs and service-account tokens are collapsed behind a toggle.

**Edit** - values are decoded to plain text and masked until revealed. You can change values,
add keys, and remove keys. Nothing is written until you review a diff of exactly what will
change and confirm it.

Two categories are shown read-only, because writing them would fail or cause harm:

- secrets marked `immutable`
- `kubernetes.io/service-account-token` and `bootstrap.kubernetes.io/token`, which the cluster
  populates itself

Values that are not valid UTF-8 (TLS keys, images, gzipped Helm payloads) are flagged `binary`,
shown read-only, and passed through byte-for-byte when you save a sibling key.

Saves use a PUT carrying the `resourceVersion` you loaded, so if anything changed the secret in
the meantime the write is rejected rather than silently clobbering it.

**Restart** - the app scans the namespace for workloads referencing the secret through any of
`envFrom`, `env.valueFrom.secretKeyRef`, secret volumes, projected volumes, and
`imagePullSecrets`, and reports how each one uses it. Restarting stamps
`kubectl.kubernetes.io/restarted-at` on the pod template - the same mechanism as
`kubectl rollout restart` - and then polls until the rollout converges.

Deployments, StatefulSets, and DaemonSets are all supported.

### Rollback

Every workload detail page lists its revision history and can roll back to any entry.
Deployments restore the pod template from the corresponding ReplicaSet; stateful sets and
daemon sets apply the stored `ControllerRevision`, which is already a strategic-merge patch.

Kubernetes renumbers revisions on rollback - rolling back to #1 produces a new #3 rather than
moving you back to #1 - so the history reads forward after the fact. The UI says so rather than
reporting that the revision vanished.

### Metrics and logs

Workload detail pages have **Metrics** and **Logs** buttons.

Metrics are four charts - CPU, memory, network in/out, filesystem read/write - over a
selectable window, queried from Prometheus by exact pod name. Hovering the timeline reads out
the timestamp and value at that point. No ingress or port-forward is needed: Prometheus is
reached through the API server's service proxy.

Logs stream from the selected container, defaulting to the last 100 lines with follow enabled,
with a previous-container toggle for reading a crashed instance.

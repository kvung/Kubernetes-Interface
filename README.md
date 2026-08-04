# Kubernetes Interface

A local web UI for editing namespaces and Secrets as plain text, and restarting exactly
the workloads that consume them - instead of stringing together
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

Each file is loaded into its **own** `KubeConfig` instance and they are never merged.
`@kubernetes/client-node` caches credentials keyed on the kubeconfig _username_, so merging two
configs that both use `kubernetes-admin` can serve one cluster's credentials to the other.

## What it does

**Browse** - active namespaces, then secrets within one. The list shows key names and sizes
but never values. Helm release blobs and service-account tokens are collapsed behind a toggle.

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

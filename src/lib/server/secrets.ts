import { error } from "@sveltejs/kit";
import type { V1Secret } from "@kubernetes/client-node";
import { activeClients, callK8s } from "./kube";
import type {
  ReadOnlyReason,
  SecretDetail,
  SecretEntry,
  SecretSummary,
} from "$lib/types";

const MANAGED_TYPES = new Set([
  "kubernetes.io/service-account-token",
  "bootstrap.kubernetes.io/token",
]);

const NOISE_TYPES = new Set([
  "helm.sh/release.v1",
  "kubernetes.io/service-account-token",
  "bootstrap.kubernetes.io/token",
]);

function readOnlyReasonFor(secret: V1Secret): ReadOnlyReason {
  if (secret.immutable) return "immutable";
  if (MANAGED_TYPES.has(secret.type ?? "")) return "service-account-token";
  return null;
}

function decodeEntry(key: string, b64: string): SecretEntry {
  const buf = Buffer.from(b64 ?? "", "base64");
  const text = buf.toString("utf8");
  const isText = !buf.includes(0) && Buffer.from(text, "utf8").equals(buf);

  return {
    key,
    kind: isText ? "text" : "binary",
    value: isText ? text : buf.toString("base64"),
    bytes: buf.length,
  };
}

function encodeEntry(entry: SecretEntry): string {
  return entry.kind === "text"
    ? Buffer.from(entry.value, "utf8").toString("base64")
    : Buffer.from(entry.value, "base64").toString("base64");
}

export async function listSecrets(namespace: string): Promise<SecretSummary[]> {
  const { core, ref } = activeClients();

  const res = await callK8s(ref, `list secrets in namespace ${namespace}`, () =>
    core.listNamespacedSecret({ namespace }),
  );

  return res.items
    .map((secret): SecretSummary => {
      const data = secret.data ?? {};
      const keys = Object.keys(data).sort();
      const type = secret.type ?? "Opaque";

      return {
        name: secret.metadata?.name ?? "(unnamed)",
        type,
        keys,
        totalBytes: keys.reduce(
          (sum, k) => sum + Buffer.from(data[k] ?? "", "base64").length,
          0,
        ),
        readOnlyReason: readOnlyReasonFor(secret),
        noise: NOISE_TYPES.has(type),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getSecret(
  namespace: string,
  name: string,
): Promise<SecretDetail> {
  const { core, ref } = activeClients();

  const secret = await callK8s(ref, `read secret ${name}`, () =>
    core.readNamespacedSecret({ namespace, name }),
  );

  const data = secret.data ?? {};

  return {
    namespace,
    name,
    type: secret.type ?? "Opaque",
    resourceVersion: secret.metadata?.resourceVersion ?? "",
    readOnlyReason: readOnlyReasonFor(secret),
    entries: Object.keys(data)
      .sort()
      .map((key) => decodeEntry(key, data[key])),
    labels: secret.metadata?.labels ?? {},
    annotations: secret.metadata?.annotations ?? {},
  };
}

export type SaveInput = {
  namespace: string;
  name: string;
  resourceVersion: string;
  entries: SecretEntry[];
};

export async function saveSecret(input: SaveInput): Promise<SecretDetail> {
  const { namespace, name, resourceVersion, entries } = input;
  const { core, ref } = activeClients();

  const current = await callK8s(ref, `read secret ${name}`, () =>
    core.readNamespacedSecret({ namespace, name }),
  );

  const reason = readOnlyReasonFor(current);
  if (reason === "immutable") {
    error(400, {
      message: `Secret ${name} is immutable.`,
      hint: "Immutable secrets cannot be updated in place - one must be deleted and recreated, which this tool does not do.",
    });
  }
  if (reason === "service-account-token") {
    error(400, {
      message: `Secret ${name} is managed by Kubernetes.`,
      hint: `Secrets of type ${current.type} are populated by the cluster and must not be edited by hand.`,
    });
  }

  const seen = new Set<string>();
  for (const entry of entries) {
    if (!/^[A-Za-z0-9._-]+$/.test(entry.key)) {
      error(400, {
        message: `"${entry.key}" is not a valid secret key.`,
        hint: "Keys may contain letters, digits, and the characters - _ . only.",
      });
    }
    if (seen.has(entry.key)) {
      error(400, {
        message: `Duplicate key "${entry.key}".`,
        hint: "Each key must appear once.",
      });
    }
    seen.add(entry.key);
  }

  const data: Record<string, string> = {};
  for (const entry of entries) data[entry.key] = encodeEntry(entry);

  const body: V1Secret = {
    ...current,
    metadata: { ...current.metadata, resourceVersion },
    data,
    stringData: undefined,
  };

  await callK8s(ref, `update secret ${name}`, () =>
    core.replaceNamespacedSecret({ namespace, name, body }),
  );

  return getSecret(namespace, name);
}

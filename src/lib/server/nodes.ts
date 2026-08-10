import * as https from "node:https";
import { Metrics } from "@kubernetes/client-node";
import type {
  KubeConfig,
  V1Container,
  V1Node,
  V1Pod,
} from "@kubernetes/client-node";
import { activeClients, callK8s, kubeConfigFor } from "./kube";
import type { ContextRef } from "$lib/types";
import { parseCpuToMillicores, parseQuantity } from "$utils/quantity";
import type {
  NodeCondition,
  NodeDetail,
  NodeInfo,
  NodeList,
  NodeResource,
  StatusTone,
} from "$lib/types";

const ROLE_PREFIX = "node-role.kubernetes.io/";
const KUBELET_TIMEOUT_MS = 4000;

type Usage = { cpu: number; memory: number };

type PodTotals = {
  cpuRequest: number;
  cpuLimit: number;
  memoryRequest: number;
  memoryLimit: number;
  storageRequest: number;
  storageLimit: number;
};

const ZERO_TOTALS: PodTotals = {
  cpuRequest: 0,
  cpuLimit: 0,
  memoryRequest: 0,
  memoryLimit: 0,
  storageRequest: 0,
  storageLimit: 0,
};

type Pick = (container: V1Container) => number;

function effectiveRequest(pod: V1Pod, pick: Pick): number {
  let total = 0;
  for (const container of pod.spec?.containers ?? []) total += pick(container);

  let sidecars = 0;
  let initPeak = 0;

  for (const container of pod.spec?.initContainers ?? []) {
    const amount = pick(container);

    if (container.restartPolicy === "Always") {
      total += amount;
      sidecars += amount;
      initPeak = Math.max(initPeak, sidecars);
    } else {
      initPeak = Math.max(initPeak, sidecars + amount);
    }
  }

  return Math.max(total, initPeak);
}

function podTotals(pod: V1Pod): PodTotals {
  const cpu = (key: "requests" | "limits"): Pick => (c) =>
    parseCpuToMillicores(c.resources?.[key]?.cpu);
  const quantity =
    (key: "requests" | "limits", resource: string): Pick =>
    (c) =>
      parseQuantity(c.resources?.[key]?.[resource]);

  return {
    cpuRequest: effectiveRequest(pod, cpu("requests")),
    cpuLimit: effectiveRequest(pod, cpu("limits")),
    memoryRequest: effectiveRequest(pod, quantity("requests", "memory")),
    memoryLimit: effectiveRequest(pod, quantity("limits", "memory")),
    storageRequest: effectiveRequest(pod, quantity("requests", "ephemeral-storage")),
    storageLimit: effectiveRequest(pod, quantity("limits", "ephemeral-storage")),
  };
}

function sumPods(pods: V1Pod[]): PodTotals {
  return pods.reduce((acc, pod) => {
    const totals = podTotals(pod);
    return {
      cpuRequest: acc.cpuRequest + totals.cpuRequest,
      cpuLimit: acc.cpuLimit + totals.cpuLimit,
      memoryRequest: acc.memoryRequest + totals.memoryRequest,
      memoryLimit: acc.memoryLimit + totals.memoryLimit,
      storageRequest: acc.storageRequest + totals.storageRequest,
      storageLimit: acc.storageLimit + totals.storageLimit,
    };
  }, ZERO_TOTALS);
}

function statusOf(node: V1Node): { status: string; tone: StatusTone; ready: boolean } {
  const ready = node.status?.conditions?.find((c) => c.type === "Ready");
  const unschedulable = node.spec?.unschedulable === true;

  if (ready?.status !== "True") {
    const label = ready?.status === "False" ? "NotReady" : "Unknown";
    return {
      status: unschedulable ? `${label},SchedulingDisabled` : label,
      tone: "error",
      ready: false,
    };
  }

  return {
    status: unschedulable ? "Ready,SchedulingDisabled" : "Ready",
    tone: unschedulable ? "warn" : "ok",
    ready: true,
  };
}

function rolesOf(node: V1Node): string[] {
  const roles = Object.keys(node.metadata?.labels ?? {})
    .filter((k) => k.startsWith(ROLE_PREFIX))
    .map((k) => k.slice(ROLE_PREFIX.length))
    .filter(Boolean);
  return roles.length > 0 ? roles.sort() : ["<none>"];
}

function addressOf(node: V1Node, type: string): string | null {
  return node.status?.addresses?.find((a) => a.type === type)?.address ?? null;
}

async function fetchNodeUsage(): Promise<Map<string, Usage> | null> {
  try {
    const metrics = new Metrics(kubeConfigFor(activeClients().ref));
    const result = await metrics.getNodeMetrics();

    return new Map(
      result.items.map((item) => [
        item.metadata.name,
        {
          cpu: parseCpuToMillicores(item.usage.cpu),
          memory: parseQuantity(item.usage.memory),
        },
      ]),
    );
  } catch {
    return null;
  }
}

type NodeStats = {
  cpu: number;
  memory: number;
  fsUsed: number;
  fsCapacity: number;
  startTime: Date | null;
};

type KubeletSummary = {
  node?: {
    startTime?: string;
    cpu?: { usageNanoCores?: number };
    memory?: { workingSetBytes?: number };
    fs?: { usedBytes?: number; capacityBytes?: number };
  };
};

async function getJson(kc: KubeConfig, url: URL): Promise<unknown> {
  const options: https.RequestOptions = {
    hostname: url.hostname,
    port: url.port || 443,
    path: url.pathname + url.search,
    method: "GET",
    timeout: KUBELET_TIMEOUT_MS,
  };

  await kc.applyToHTTPSOptions(options);

  return new Promise((resolve, reject) => {
    const request = https.request(options, (response) => {
      const status = response.statusCode ?? 0;
      if (status >= 400) {
        response.resume();
        reject(new Error(`HTTP ${status}`));
        return;
      }

      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => (body += chunk));
      response.on("end", () => {
        try {
          resolve(JSON.parse(body));
        } catch (err) {
          reject(err);
        }
      });
    });

    request.on("timeout", () => request.destroy(new Error("kubelet timed out")));
    request.on("error", reject);
    request.end();
  });
}

async function fetchNodeStats(
  ref: ContextRef,
  name: string,
): Promise<NodeStats | null> {
  try {
    const kc = kubeConfigFor(ref);
    const server = kc.getCurrentCluster()?.server;
    if (!server) return null;

    const url = new URL(
      `${server.replace(/\/$/, "")}/api/v1/nodes/${encodeURIComponent(name)}/proxy/stats/summary`,
    );

    const node = ((await getJson(kc, url)) as KubeletSummary).node;
    if (!node) return null;

    return {
      cpu: Math.round((node.cpu?.usageNanoCores ?? 0) / 1e6),
      memory: node.memory?.workingSetBytes ?? 0,
      fsUsed: node.fs?.usedBytes ?? 0,
      fsCapacity: node.fs?.capacityBytes ?? 0,
      startTime: node.startTime ? new Date(node.startTime) : null,
    };
  } catch {
    return null;
  }
}

async function fetchAllNodeStats(
  ref: ContextRef,
  names: string[],
): Promise<Map<string, NodeStats>> {
  const results = await Promise.all(
    names.map(async (name) => [name, await fetchNodeStats(ref, name)] as const),
  );

  return new Map(
    results.filter((entry): entry is [string, NodeStats] => entry[1] !== null),
  );
}

function buildNode(
  node: V1Node,
  pods: V1Pod[],
  usage: Usage | undefined,
  stats: NodeStats | undefined,
): NodeInfo {
  const { status, tone } = statusOf(node);
  const totals = sumPods(pods);

  const cpu: NodeResource = {
    used: usage?.cpu ?? stats?.cpu ?? null,
    requested: totals.cpuRequest,
    limit: totals.cpuLimit,
    allocatable: parseCpuToMillicores(node.status?.allocatable?.cpu),
    capacity: parseCpuToMillicores(node.status?.capacity?.cpu),
  };

  const memory: NodeResource = {
    used: usage?.memory ?? stats?.memory ?? null,
    requested: totals.memoryRequest,
    limit: totals.memoryLimit,
    allocatable: parseQuantity(node.status?.allocatable?.memory),
    capacity: parseQuantity(node.status?.capacity?.memory),
  };

  return {
    name: node.metadata?.name ?? "(unnamed)",
    status,
    tone,
    schedulable: node.spec?.unschedulable !== true,
    roles: rolesOf(node),
    internalIP: addressOf(node, "InternalIP"),
    externalIP: addressOf(node, "ExternalIP"),
    version: node.status?.nodeInfo?.kubeletVersion ?? "-",
    createdAt: node.metadata?.creationTimestamp
      ? new Date(node.metadata.creationTimestamp)
      : null,
    cpu,
    memory,
    pods: {
      used: pods.length,
      allocatable: Number(node.status?.allocatable?.pods ?? 0),
    },
  };
}

function podsByNode(pods: V1Pod[]): Map<string, V1Pod[]> {
  const grouped = new Map<string, V1Pod[]>();

  for (const pod of pods) {
    const node = pod.spec?.nodeName;
    if (!node) continue;
    if (pod.status?.phase === "Succeeded" || pod.status?.phase === "Failed") continue;

    const list = grouped.get(node) ?? [];
    list.push(pod);
    grouped.set(node, list);
  }

  return grouped;
}

export async function listNodes(): Promise<NodeList> {
  const { core, ref } = activeClients();

  const [nodes, pods, usage] = await Promise.all([
    callK8s(ref, "list nodes", () => core.listNode()),
    callK8s(ref, "list pods", () => core.listPodForAllNamespaces()),
    fetchNodeUsage(),
  ]);

  const names = nodes.items.map((n) => n.metadata?.name ?? "");
  const stats = await fetchAllNodeStats(ref, names);
  const grouped = podsByNode(pods.items);

  return {
    metricsAvailable: usage !== null || stats.size > 0,
    nodes: nodes.items
      .map((node) => {
        const name = node.metadata?.name ?? "";
        return buildNode(
          node,
          grouped.get(name) ?? [],
          usage?.get(name),
          stats.get(name),
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function getNode(name: string): Promise<NodeDetail> {
  const { core, ref } = activeClients();

  const [node, pods, usage, stats] = await Promise.all([
    callK8s(ref, `read node ${name}`, () => core.readNode({ name })),
    callK8s(ref, `list pods on node ${name}`, () =>
      core.listPodForAllNamespaces({ fieldSelector: `spec.nodeName=${name}` }),
    ),
    fetchNodeUsage(),
    fetchNodeStats(ref, name),
  ]);

  const running = pods.items.filter(
    (p) => p.status?.phase !== "Succeeded" && p.status?.phase !== "Failed",
  );

  const base = buildNode(node, running, usage?.get(name), stats ?? undefined);

  const conditions: NodeCondition[] = (node.status?.conditions ?? []).map((c) => ({
    type: c.type,
    status: c.status,
    reason: c.reason ?? null,
    message: c.message ?? null,
    lastTransitionAt: c.lastTransitionTime ? new Date(c.lastTransitionTime) : null,
    healthy: c.type === "Ready" ? c.status === "True" : c.status === "False",
  }));

  const ready = conditions.find((c) => c.type === "Ready");
  const info = node.status?.nodeInfo;

  const totals = sumPods(running);

  const storage: NodeResource = {
    used: stats?.fsUsed ?? null,
    requested: totals.storageRequest,
    limit: totals.storageLimit,
    allocatable: parseQuantity(node.status?.allocatable?.["ephemeral-storage"]),
    capacity: parseQuantity(node.status?.capacity?.["ephemeral-storage"]),
  };

  return {
    ...base,
    hostname: addressOf(node, "Hostname"),
    readySince:
      stats?.startTime ?? (ready?.status === "True" ? ready.lastTransitionAt : null),
    storage,
    labels: node.metadata?.labels ?? {},
    annotations: node.metadata?.annotations ?? {},
    conditions,
    taints: (node.spec?.taints ?? []).map((t, i) => ({
      id: `${t.key}-${t.effect}-${i}`,
      key: t.key,
      value: t.value ?? null,
      effect: t.effect,
    })),
    system: {
      architecture: info?.architecture ?? "-",
      operatingSystem: info?.operatingSystem ?? "-",
      osImage: info?.osImage ?? "-",
      kernelVersion: info?.kernelVersion ?? "-",
      containerRuntime: info?.containerRuntimeVersion ?? "-",
      kubeletVersion: info?.kubeletVersion ?? "-",
      kubeProxyVersion: info?.kubeProxyVersion || "-",
      machineID: info?.machineID ?? "-",
      systemUUID: info?.systemUUID ?? "-",
      bootID: info?.bootID ?? "-",
    },
    podCount: running.length,
  };
}

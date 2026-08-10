import { activeClients, callK8s } from "./kube";
import { listPods } from "./pods";
import type { ClusterEvent, ClusterOverview } from "$lib/types";

function hrefFor(kind: string, namespace: string, name: string): string | null {
  if (!namespace || !name) return null;

  switch (kind) {
    case "Pod":
      return `/pods/${namespace}/${name}`;
    case "Deployment":
      return `/deployments/${namespace}/${name}`;
    case "StatefulSet":
      return `/statefulsets/${namespace}/${name}`;
    case "DaemonSet":
      return `/daemonsets/${namespace}/${name}`;
    case "Node":
      return `/nodes/${name}`;
    case "Namespace":
      return `/ns/${name}`;
    default:
      return null;
  }
}

export async function listClusterEvents(): Promise<ClusterEvent[]> {
  const { core, ref } = activeClients();

  const res = await callK8s(ref, "list events", () => core.listEventForAllNamespaces());

  return res.items
    .map((e): ClusterEvent => {
      const last = e.lastTimestamp ?? e.eventTime ?? e.firstTimestamp;
      const first = e.firstTimestamp ?? e.eventTime ?? e.lastTimestamp;

      const namespace = e.metadata?.namespace ?? e.involvedObject?.namespace ?? "";
      const objectKind = e.involvedObject?.kind ?? "Unknown";
      const objectName = e.involvedObject?.name ?? "";

      return {
        id: e.metadata?.uid ?? `${e.reason}-${e.metadata?.name}`,
        type: e.type ?? "Normal",
        reason: e.reason ?? "-",
        message: e.message ?? "",
        count: e.count ?? 1,
        firstAt: first ? new Date(first) : null,
        lastAt: last ? new Date(last) : null,
        source: e.source?.component ?? e.reportingComponent ?? "-",
        namespace,
        objectKind,
        objectName,
        href: hrefFor(objectKind, namespace, objectName),
      };
    })
    .sort((a, b) => (b.lastAt?.getTime() ?? 0) - (a.lastAt?.getTime() ?? 0));
}

export async function clusterOverview(): Promise<ClusterOverview> {
  const { core, apps, ref } = activeClients();

  const [nodes, namespaces, pods, deployments, statefulSets, daemonSets, events] =
    await Promise.all([
      callK8s(ref, "list nodes", () => core.listNode()),
      callK8s(ref, "list namespaces", () => core.listNamespace()),
      listPods(),
      callK8s(ref, "list deployments", () => apps.listDeploymentForAllNamespaces()),
      callK8s(ref, "list statefulsets", () => apps.listStatefulSetForAllNamespaces()),
      callK8s(ref, "list daemonsets", () => apps.listDaemonSetForAllNamespaces()),
      callK8s(ref, "list events", () => core.listEventForAllNamespaces()),
    ]);

  const nodesReady = nodes.items.filter((n) =>
    n.status?.conditions?.some((c) => c.type === "Ready" && c.status === "True"),
  ).length;

  const live = pods.filter(
    (p) => p.status !== "Completed" && p.status !== "Succeeded",
  );

  return {
    nodes: { healthy: nodesReady, total: nodes.items.length },
    namespaces: namespaces.items.filter((n) => n.status?.phase === "Active").length,
    pods: {
      ready: live.filter((p) => p.tone === "ok").length,
      notReady: live.filter((p) => p.tone === "warn").length,
      failing: live.filter((p) => p.tone === "error").length,
      total: live.length,
    },
    deployments: {
      healthy: deployments.items.filter(
        (d) => (d.status?.readyReplicas ?? 0) >= (d.spec?.replicas ?? 1),
      ).length,
      total: deployments.items.length,
    },
    statefulSets: {
      healthy: statefulSets.items.filter(
        (s) => (s.status?.readyReplicas ?? 0) >= (s.spec?.replicas ?? 1),
      ).length,
      total: statefulSets.items.length,
    },
    daemonSets: {
      healthy: daemonSets.items.filter(
        (d) =>
          (d.status?.numberReady ?? 0) >= (d.status?.desiredNumberScheduled ?? 0),
      ).length,
      total: daemonSets.items.length,
    },
    warnings: events.items.filter((e) => e.type === "Warning").length,
  };
}

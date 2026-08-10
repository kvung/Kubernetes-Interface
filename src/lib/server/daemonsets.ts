import { PatchStrategy, setHeaderOptions } from "@kubernetes/client-node";
import type { V1ControllerRevision, V1DaemonSet } from "@kubernetes/client-node";
import { error } from "@sveltejs/kit";
import { activeClients, callK8s } from "./kube";
import { describeContainers } from "./containers";
import { listEventsFor, listPodsBySelector } from "./pods";
import type {
  ControllerRevisionInfo,
  DaemonSetDetail,
  DaemonSetInfo,
  PodInfo,
  ResourceEvent,
  StatusTone,
} from "$lib/types";

function describe(
  desired: number,
  ready: number,
  updated: number,
  misscheduled: number,
): { status: string; tone: StatusTone } {
  if (desired === 0) return { status: "Not scheduled", tone: "neutral" };
  if (ready === 0) return { status: "Unavailable", tone: "error" };
  if (misscheduled > 0) return { status: "Misscheduled", tone: "warn" };
  if (updated < desired) return { status: "Rolling out", tone: "warn" };
  if (ready < desired) return { status: "Degraded", tone: "warn" };

  return { status: "Ready", tone: "ok" };
}

function summarise(set: V1DaemonSet): DaemonSetInfo {
  const status = set.status;

  const desired = status?.desiredNumberScheduled ?? 0;
  const ready = status?.numberReady ?? 0;
  const updated = status?.updatedNumberScheduled ?? 0;
  const misscheduled = status?.numberMisscheduled ?? 0;

  return {
    name: set.metadata?.name ?? "(unnamed)",
    namespace: set.metadata?.namespace ?? "(unknown)",
    ...describe(desired, ready, updated, misscheduled),
    desired,
    current: status?.currentNumberScheduled ?? 0,
    ready,
    updated,
    available: status?.numberAvailable ?? 0,
    misscheduled,
    images: (set.spec?.template?.spec?.containers ?? [])
      .map((c) => c.image ?? "")
      .filter(Boolean),
    updateStrategy: set.spec?.updateStrategy?.type ?? "RollingUpdate",
    createdAt: set.metadata?.creationTimestamp
      ? new Date(set.metadata.creationTimestamp)
      : null,
  };
}

function selectorOf(set: V1DaemonSet): Record<string, string> {
  return set.spec?.selector?.matchLabels ?? {};
}

function revisionImages(revision: V1ControllerRevision): string[] {
  const containers = (
    revision.data as
      | { spec?: { template?: { spec?: { containers?: Array<{ image?: string }> } } } }
      | undefined
  )?.spec?.template?.spec?.containers;

  return (containers ?? []).map((c) => c.image ?? "").filter(Boolean);
}

export async function listDaemonSets(namespace?: string): Promise<DaemonSetInfo[]> {
  const { apps, ref } = activeClients();

  const res = namespace
    ? await callK8s(ref, `list daemonsets in namespace ${namespace}`, () =>
        apps.listNamespacedDaemonSet({ namespace }),
      )
    : await callK8s(ref, "list daemonsets", () => apps.listDaemonSetForAllNamespaces());

  return res.items
    .map(summarise)
    .sort(
      (a, b) =>
        a.namespace.localeCompare(b.namespace) || a.name.localeCompare(b.name),
    );
}

export async function getDaemonSet(
  namespace: string,
  name: string,
): Promise<DaemonSetDetail> {
  const { apps, ref } = activeClients();

  const set = await callK8s(ref, `read daemonset ${name}`, () =>
    apps.readNamespacedDaemonSet({ namespace, name }),
  );

  const revisions = await callK8s(ref, `list revisions for ${name}`, () =>
    apps.listNamespacedControllerRevision({ namespace }),
  );

  const uid = set.metadata?.uid;
  const currentRevisionName = revisions.items
    .filter((rev) => rev.metadata?.ownerReferences?.some((o) => o.uid === uid))
    .reduce<V1ControllerRevision | null>(
      (latest, rev) =>
        !latest || (rev.revision ?? 0) > (latest.revision ?? 0) ? rev : latest,
      null,
    )?.metadata?.name;

  const history: ControllerRevisionInfo[] = revisions.items
    .filter((rev) => rev.metadata?.ownerReferences?.some((o) => o.uid === uid))
    .map((rev) => ({
      id: rev.metadata?.uid ?? rev.metadata?.name ?? "",
      name: rev.metadata?.name ?? "(unnamed)",
      revision: rev.revision ?? 0,
      images: revisionImages(rev),
      createdAt: rev.metadata?.creationTimestamp
        ? new Date(rev.metadata.creationTimestamp)
        : null,
      current: rev.metadata?.name === currentRevisionName,
      pending: false,
    }))
    .sort((a, b) => b.revision - a.revision);

  const rolling = set.spec?.updateStrategy?.rollingUpdate;
  const podSpec = set.spec?.template?.spec;

  return {
    ...summarise(set),
    maxUnavailable: rolling?.maxUnavailable != null ? String(rolling.maxUnavailable) : null,
    maxSurge: rolling?.maxSurge != null ? String(rolling.maxSurge) : null,
    revisionHistoryLimit: set.spec?.revisionHistoryLimit ?? null,
    minReadySeconds: set.spec?.minReadySeconds ?? 0,
    nodeSelector: podSpec?.nodeSelector ?? {},
    hostNetwork: podSpec?.hostNetwork === true,
    selector: selectorOf(set),
    labels: set.metadata?.labels ?? {},
    annotations: set.metadata?.annotations ?? {},
    containers: describeContainers(podSpec),
    tolerations: (podSpec?.tolerations ?? []).map((t, i) => ({
      id: `${t.key ?? "*"}-${t.effect ?? "*"}-${i}`,
      key: t.key ?? null,
      value: t.value ?? null,
      operator: t.operator ?? null,
      effect: t.effect ?? null,
      seconds: t.tolerationSeconds ?? null,
    })),
    conditions: (set.status?.conditions ?? []).map((c) => ({
      type: c.type,
      status: c.status,
      reason: c.reason ?? null,
      message: c.message ?? null,
      lastUpdateAt: c.lastTransitionTime ? new Date(c.lastTransitionTime) : null,
      lastTransitionAt: c.lastTransitionTime ? new Date(c.lastTransitionTime) : null,
      healthy: c.status === "True",
    })),
    revisions: history,
  };
}

export async function daemonSetSelector(
  namespace: string,
  name: string,
): Promise<Record<string, string>> {
  const { apps, ref } = activeClients();

  const set = await callK8s(ref, `read daemonset ${name}`, () =>
    apps.readNamespacedDaemonSet({ namespace, name }),
  );

  return selectorOf(set);
}

export async function listDaemonSetPods(
  namespace: string,
  name: string,
): Promise<PodInfo[]> {
  const selector = Object.entries(await daemonSetSelector(namespace, name))
    .map(([key, value]) => `${key}=${value}`)
    .join(",");

  if (!selector) return [];

  return listPodsBySelector(namespace, selector);
}

export async function listDaemonSetEvents(
  namespace: string,
  name: string,
): Promise<ResourceEvent[]> {
  return listEventsFor(namespace, "DaemonSet", name);
}

export async function restartDaemonSet(
  namespace: string,
  name: string,
): Promise<void> {
  const { apps, ref } = activeClients();

  const body = {
    spec: {
      template: {
        metadata: {
          annotations: {
            "kubectl.kubernetes.io/restarted-at": new Date().toISOString(),
          },
        },
      },
    },
  };

  await callK8s(ref, `restart daemonset ${name}`, () =>
    apps.patchNamespacedDaemonSet(
      { namespace, name, body },
      setHeaderOptions("Content-Type", PatchStrategy.StrategicMergePatch),
    ),
  );
}

export async function rollbackDaemonSet(
  namespace: string,
  name: string,
  revision: number,
): Promise<void> {
  const { apps, ref } = activeClients();

  const [set, revisions] = await Promise.all([
    callK8s(ref, `read daemonset ${name}`, () =>
      apps.readNamespacedDaemonSet({ namespace, name }),
    ),
    callK8s(ref, `list revisions for ${name}`, () =>
      apps.listNamespacedControllerRevision({ namespace }),
    ),
  ]);

  const uid = set.metadata?.uid;
  const owned = revisions.items.filter((rev) =>
    rev.metadata?.ownerReferences?.some((o) => o.uid === uid),
  );

  const target = owned.find((rev) => rev.revision === revision);

  if (!target) {
    error(404, {
      message: `Revision ${revision} is no longer available for ${name}.`,
      hint: "Rolling back renumbers the restored revision to the newest number, so the list may have shifted since this page loaded. Reload and pick again.",
    });
  }

  const newest = owned.reduce((max, rev) => Math.max(max, rev.revision ?? 0), 0);
  if (revision === newest) {
    error(400, {
      message: `${name} is already on revision ${revision}.`,
      hint: "Pick a different revision to roll back to.",
    });
  }

  if (!target.data) {
    error(400, { message: `Revision ${revision} has no stored pod template.` });
  }

  await callK8s(ref, `roll back daemonset ${name} to revision ${revision}`, () =>
    apps.patchNamespacedDaemonSet(
      { namespace, name, body: target.data },
      setHeaderOptions("Content-Type", PatchStrategy.StrategicMergePatch),
    ),
  );
}

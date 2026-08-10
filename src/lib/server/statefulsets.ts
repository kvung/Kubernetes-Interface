import { PatchStrategy, setHeaderOptions } from "@kubernetes/client-node";
import type { V1ControllerRevision, V1StatefulSet } from "@kubernetes/client-node";
import { error } from "@sveltejs/kit";
import { activeClients, callK8s } from "./kube";
import { describeContainers } from "./containers";
import { listEventsFor, listPodsBySelector } from "./pods";
import type {
  ControllerRevisionInfo,
  PodInfo,
  ResourceEvent,
  StatefulSetDetail,
  StatefulSetInfo,
  StatusTone,
  VolumeClaimTemplate,
} from "$lib/types";

const REVISION_ANNOTATION = "deployment.kubernetes.io/revision";

function describe(
  set: V1StatefulSet,
  desired: number,
  ready: number,
): { status: string; tone: StatusTone } {
  if (desired === 0) return { status: "Scaled to zero", tone: "neutral" };

  const current = set.status?.currentRevision;
  const update = set.status?.updateRevision;

  if (ready === 0) return { status: "Unavailable", tone: "error" };
  if (current && update && current !== update) {
    return { status: "Rolling out", tone: "warn" };
  }
  if (ready < desired) return { status: "Progressing", tone: "warn" };

  return { status: "Ready", tone: "ok" };
}

function summarise(set: V1StatefulSet): StatefulSetInfo {
  const desired = set.spec?.replicas ?? 1;
  const status = set.status;
  const ready = status?.readyReplicas ?? 0;

  return {
    name: set.metadata?.name ?? "(unnamed)",
    namespace: set.metadata?.namespace ?? "(unknown)",
    ...describe(set, desired, ready),
    desired,
    ready,
    current: status?.currentReplicas ?? 0,
    updated: status?.updatedReplicas ?? 0,
    available: status?.availableReplicas ?? 0,
    images: (set.spec?.template?.spec?.containers ?? [])
      .map((c) => c.image ?? "")
      .filter(Boolean),
    serviceName: set.spec?.serviceName ?? null,
    updateStrategy: set.spec?.updateStrategy?.type ?? "RollingUpdate",
    createdAt: set.metadata?.creationTimestamp
      ? new Date(set.metadata.creationTimestamp)
      : null,
  };
}

function selectorOf(set: V1StatefulSet): Record<string, string> {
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

export async function listStatefulSets(
  namespace?: string,
): Promise<StatefulSetInfo[]> {
  const { apps, ref } = activeClients();

  const res = namespace
    ? await callK8s(ref, `list statefulsets in namespace ${namespace}`, () =>
        apps.listNamespacedStatefulSet({ namespace }),
      )
    : await callK8s(ref, "list statefulsets", () =>
        apps.listStatefulSetForAllNamespaces(),
      );

  return res.items
    .map(summarise)
    .sort(
      (a, b) =>
        a.namespace.localeCompare(b.namespace) || a.name.localeCompare(b.name),
    );
}

export async function getStatefulSet(
  namespace: string,
  name: string,
): Promise<StatefulSetDetail> {
  const { apps, ref } = activeClients();

  const set = await callK8s(ref, `read statefulset ${name}`, () =>
    apps.readNamespacedStatefulSet({ namespace, name }),
  );

  const revisions = await callK8s(ref, `list revisions for ${name}`, () =>
    apps.listNamespacedControllerRevision({ namespace }),
  );

  const uid = set.metadata?.uid;
  const currentRevision = set.status?.currentRevision ?? null;
  const updateRevision = set.status?.updateRevision ?? null;

  const volumeClaims: VolumeClaimTemplate[] = (set.spec?.volumeClaimTemplates ?? []).map(
    (claim) => ({
      name: claim.metadata?.name ?? "(unnamed)",
      storage: claim.spec?.resources?.requests?.storage ?? null,
      accessModes: claim.spec?.accessModes ?? [],
      storageClass: claim.spec?.storageClassName ?? null,
    }),
  );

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
      current: rev.metadata?.name === currentRevision,
      pending: rev.metadata?.name === updateRevision && updateRevision !== currentRevision,
    }))
    .sort((a, b) => b.revision - a.revision);

  return {
    ...summarise(set),
    podManagementPolicy: set.spec?.podManagementPolicy ?? "OrderedReady",
    partition: set.spec?.updateStrategy?.rollingUpdate?.partition ?? null,
    revisionHistoryLimit: set.spec?.revisionHistoryLimit ?? null,
    minReadySeconds: set.spec?.minReadySeconds ?? 0,
    currentRevision,
    updateRevision,
    selector: selectorOf(set),
    labels: set.metadata?.labels ?? {},
    annotations: set.metadata?.annotations ?? {},
    containers: describeContainers(set.spec?.template?.spec),
    volumeClaims,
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

export async function statefulSetSelector(
  namespace: string,
  name: string,
): Promise<Record<string, string>> {
  const { apps, ref } = activeClients();

  const set = await callK8s(ref, `read statefulset ${name}`, () =>
    apps.readNamespacedStatefulSet({ namespace, name }),
  );

  return selectorOf(set);
}

export async function listStatefulSetPods(
  namespace: string,
  name: string,
): Promise<PodInfo[]> {
  const selector = Object.entries(await statefulSetSelector(namespace, name))
    .map(([key, value]) => `${key}=${value}`)
    .join(",");

  if (!selector) return [];

  return listPodsBySelector(namespace, selector);
}

export async function listStatefulSetEvents(
  namespace: string,
  name: string,
): Promise<ResourceEvent[]> {
  return listEventsFor(namespace, "StatefulSet", name);
}

export async function rollbackStatefulSet(
  namespace: string,
  name: string,
  revision: number,
): Promise<void> {
  const { apps, ref } = activeClients();

  const [set, revisions] = await Promise.all([
    callK8s(ref, `read statefulset ${name}`, () =>
      apps.readNamespacedStatefulSet({ namespace, name }),
    ),
    callK8s(ref, `list revisions for ${name}`, () =>
      apps.listNamespacedControllerRevision({ namespace }),
    ),
  ]);

  const uid = set.metadata?.uid;
  const target = revisions.items.find(
    (rev) =>
      rev.metadata?.ownerReferences?.some((o) => o.uid === uid) &&
      rev.revision === revision,
  );

  if (!target) {
    error(404, {
      message: `Revision ${revision} is no longer available for ${name}.`,
      hint: "Rolling back renumbers the restored revision to the newest number, so the list may have shifted since this page loaded. Reload and pick again. Very old revisions are also pruned once revisionHistoryLimit is exceeded.",
    });
  }

  if (target.metadata?.name === set.status?.currentRevision) {
    error(400, {
      message: `${name} is already on revision ${revision}.`,
      hint: "Pick a different revision to roll back to.",
    });
  }

  if (!target.data) {
    error(400, { message: `Revision ${revision} has no stored pod template.` });
  }

  await callK8s(ref, `roll back statefulset ${name} to revision ${revision}`, () =>
    apps.patchNamespacedStatefulSet(
      { namespace, name, body: target.data },
      setHeaderOptions("Content-Type", PatchStrategy.StrategicMergePatch),
    ),
  );
}

export async function restartStatefulSet(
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

  await callK8s(ref, `restart statefulset ${name}`, () =>
    apps.patchNamespacedStatefulSet(
      { namespace, name, body },
      setHeaderOptions("Content-Type", PatchStrategy.StrategicMergePatch),
    ),
  );
}

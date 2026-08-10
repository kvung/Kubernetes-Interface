import { PatchStrategy, setHeaderOptions } from "@kubernetes/client-node";
import type { V1Container, V1Deployment, V1Probe } from "@kubernetes/client-node";
import { error } from "@sveltejs/kit";
import { activeClients, callK8s } from "./kube";
import { listEventsFor, listPodsBySelector } from "./pods";
import type {
  ContainerSpec,
  DeploymentDetail,
  DeploymentInfo,
  DeploymentRevision,
  PodInfo,
  ResourceEvent,
  StatusTone,
} from "$lib/types";

const REVISION_ANNOTATION = "deployment.kubernetes.io/revision";

function conditionOf(deployment: V1Deployment, type: string) {
  return deployment.status?.conditions?.find((c) => c.type === type);
}

function describe(
  deployment: V1Deployment,
  desired: number,
  ready: number,
  updated: number,
  available: number,
): { status: string; tone: StatusTone } {
  const availableCondition = conditionOf(deployment, "Available");
  const progressing = conditionOf(deployment, "Progressing");

  if (progressing?.status === "False") {
    return { status: progressing.reason ?? "ProgressDeadlineExceeded", tone: "error" };
  }

  if (desired === 0) return { status: "Scaled to zero", tone: "neutral" };

  if (availableCondition?.status === "False") {
    return { status: availableCondition.reason ?? "Unavailable", tone: "error" };
  }

  if (updated < desired || ready < desired || available < desired) {
    return { status: "Progressing", tone: "warn" };
  }

  return { status: "Available", tone: "ok" };
}

function summarise(deployment: V1Deployment): DeploymentInfo {
  const desired = deployment.spec?.replicas ?? 1;
  const status = deployment.status;

  const ready = status?.readyReplicas ?? 0;
  const updated = status?.updatedReplicas ?? 0;
  const available = status?.availableReplicas ?? 0;

  const progressing = conditionOf(deployment, "Progressing");
  const lastRollout = progressing?.lastUpdateTime ?? deployment.metadata?.creationTimestamp;

  return {
    name: deployment.metadata?.name ?? "(unnamed)",
    namespace: deployment.metadata?.namespace ?? "(unknown)",
    ...describe(deployment, desired, ready, updated, available),
    desired,
    ready,
    updated,
    available,
    images: (deployment.spec?.template?.spec?.containers ?? [])
      .map((c) => c.image ?? "")
      .filter(Boolean),
    strategy: deployment.spec?.strategy?.type ?? "RollingUpdate",
    lastRolloutAt: lastRollout ? new Date(lastRollout) : null,
    createdAt: deployment.metadata?.creationTimestamp
      ? new Date(deployment.metadata.creationTimestamp)
      : null,
  };
}

function describeProbe(kind: string, probe: V1Probe | undefined): string | null {
  if (!probe) return null;

  const target = probe.httpGet
    ? `HTTP ${probe.httpGet.path ?? "/"}:${probe.httpGet.port}`
    : probe.tcpSocket
      ? `TCP :${probe.tcpSocket.port}`
      : probe.exec
        ? `exec ${(probe.exec.command ?? []).join(" ")}`
        : probe.grpc
          ? `gRPC :${probe.grpc.port}`
          : "unknown";

  const timings = [
    probe.initialDelaySeconds ? `delay ${probe.initialDelaySeconds}s` : null,
    probe.periodSeconds ? `every ${probe.periodSeconds}s` : null,
  ]
    .filter(Boolean)
    .join(", ");

  return `${kind}: ${target}${timings ? ` (${timings})` : ""}`;
}

function describeContainer(container: V1Container, isInit: boolean): ContainerSpec {
  return {
    name: container.name,
    image: container.image ?? "(unknown)",
    isInit,
    imagePullPolicy: container.imagePullPolicy ?? "IfNotPresent",
    ports: (container.ports ?? []).map((p) =>
      [p.name, `${p.containerPort}/${p.protocol ?? "TCP"}`].filter(Boolean).join(" "),
    ),
    command: container.command ?? [],
    args: container.args ?? [],
    requests: { ...(container.resources?.requests ?? {}) },
    limits: { ...(container.resources?.limits ?? {}) },
    envCount: (container.env ?? []).length,
    envFrom: (container.envFrom ?? [])
      .map((e) => e.secretRef?.name ?? e.configMapRef?.name ?? "")
      .filter(Boolean),
    mounts: (container.volumeMounts ?? []).map((m) => ({
      name: m.name,
      path: m.mountPath,
      readOnly: m.readOnly === true,
    })),
    probes: [
      describeProbe("startup", container.startupProbe),
      describeProbe("liveness", container.livenessProbe),
      describeProbe("readiness", container.readinessProbe),
    ].filter((p): p is string => p !== null),
  };
}

function selectorOf(deployment: V1Deployment): Record<string, string> {
  return deployment.spec?.selector?.matchLabels ?? {};
}

export async function getDeployment(
  namespace: string,
  name: string,
): Promise<DeploymentDetail> {
  const { apps, ref } = activeClients();

  const deployment = await callK8s(ref, `read deployment ${name}`, () =>
    apps.readNamespacedDeployment({ namespace, name }),
  );

  const replicaSets = await callK8s(ref, `list replicasets for ${name}`, () =>
    apps.listNamespacedReplicaSet({ namespace }),
  );

  const uid = deployment.metadata?.uid;
  const currentRevision = deployment.metadata?.annotations?.[REVISION_ANNOTATION];

  const revisions: DeploymentRevision[] = replicaSets.items
    .filter((rs) => rs.metadata?.ownerReferences?.some((o) => o.uid === uid))
    .map((rs) => {
      const revision = rs.metadata?.annotations?.[REVISION_ANNOTATION];
      return {
        id: rs.metadata?.uid ?? rs.metadata?.name ?? "",
        revision: Number(revision ?? 0),
        name: rs.metadata?.name ?? "(unnamed)",
        images: (rs.spec?.template?.spec?.containers ?? [])
          .map((c) => c.image ?? "")
          .filter(Boolean),
        desired: rs.spec?.replicas ?? 0,
        ready: rs.status?.readyReplicas ?? 0,
        createdAt: rs.metadata?.creationTimestamp
          ? new Date(rs.metadata.creationTimestamp)
          : null,
        current: revision !== undefined && revision === currentRevision,
        changeCause: rs.metadata?.annotations?.["kubernetes.io/change-cause"] ?? null,
      };
    })
    .sort((a, b) => b.revision - a.revision);

  const rolling = deployment.spec?.strategy?.rollingUpdate;

  return {
    ...summarise(deployment),
    revision: currentRevision ? Number(currentRevision) : null,
    paused: deployment.spec?.paused === true,
    selector: selectorOf(deployment),
    maxSurge: rolling?.maxSurge != null ? String(rolling.maxSurge) : null,
    maxUnavailable:
      rolling?.maxUnavailable != null ? String(rolling.maxUnavailable) : null,
    minReadySeconds: deployment.spec?.minReadySeconds ?? 0,
    progressDeadlineSeconds: deployment.spec?.progressDeadlineSeconds ?? null,
    revisionHistoryLimit: deployment.spec?.revisionHistoryLimit ?? null,
    labels: deployment.metadata?.labels ?? {},
    annotations: deployment.metadata?.annotations ?? {},
    conditions: (deployment.status?.conditions ?? []).map((c) => ({
      type: c.type,
      status: c.status,
      reason: c.reason ?? null,
      message: c.message ?? null,
      lastUpdateAt: c.lastUpdateTime ? new Date(c.lastUpdateTime) : null,
      lastTransitionAt: c.lastTransitionTime ? new Date(c.lastTransitionTime) : null,
      healthy: c.status === "True",
    })),
    containers: [
      ...(deployment.spec?.template?.spec?.initContainers ?? []).map((c) =>
        describeContainer(c, true),
      ),
      ...(deployment.spec?.template?.spec?.containers ?? []).map((c) =>
        describeContainer(c, false),
      ),
    ],
    revisions,
  };
}

export async function deploymentSelector(
  namespace: string,
  name: string,
): Promise<Record<string, string>> {
  const { apps, ref } = activeClients();

  const deployment = await callK8s(ref, `read deployment ${name}`, () =>
    apps.readNamespacedDeployment({ namespace, name }),
  );

  return selectorOf(deployment);
}

export async function listDeploymentPods(
  namespace: string,
  name: string,
): Promise<PodInfo[]> {
  const selector = Object.entries(await deploymentSelector(namespace, name))
    .map(([key, value]) => `${key}=${value}`)
    .join(",");

  if (!selector) return [];

  return listPodsBySelector(namespace, selector);
}

export async function rollbackDeployment(
  namespace: string,
  name: string,
  revision: number,
): Promise<void> {
  const { apps, ref } = activeClients();

  const [deployment, replicaSets] = await Promise.all([
    callK8s(ref, `read deployment ${name}`, () =>
      apps.readNamespacedDeployment({ namespace, name }),
    ),
    callK8s(ref, `list replicasets for ${name}`, () =>
      apps.listNamespacedReplicaSet({ namespace }),
    ),
  ]);

  const uid = deployment.metadata?.uid;
  const target = replicaSets.items.find(
    (rs) =>
      rs.metadata?.ownerReferences?.some((o) => o.uid === uid) &&
      rs.metadata?.annotations?.[REVISION_ANNOTATION] === String(revision),
  );

  if (!target) {
    error(404, {
      message: `Revision ${revision} no longer exists for ${name}.`,
      hint: "Kubernetes prunes old ReplicaSets once revisionHistoryLimit is exceeded.",
    });
  }

  if (deployment.metadata?.annotations?.[REVISION_ANNOTATION] === String(revision)) {
    error(400, {
      message: `${name} is already on revision ${revision}.`,
      hint: "Pick a different revision to roll back to.",
    });
  }

  const template = structuredClone(target.spec?.template);
  if (!template) {
    error(400, { message: `Revision ${revision} has no pod template to restore.` });
  }

  const annotations = { ...(template.metadata?.annotations ?? {}) };
  delete annotations[REVISION_ANNOTATION];
  delete annotations["deployment.kubernetes.io/desired-replicas"];
  delete annotations["deployment.kubernetes.io/max-replicas"];
  template.metadata = { ...template.metadata, annotations };

  await callK8s(ref, `roll back deployment ${name} to revision ${revision}`, () =>
    apps.patchNamespacedDeployment(
      { namespace, name, body: { spec: { template } } },
      setHeaderOptions("Content-Type", PatchStrategy.StrategicMergePatch),
    ),
  );
}

export async function listDeploymentEvents(
  namespace: string,
  name: string,
): Promise<ResourceEvent[]> {
  return listEventsFor(namespace, "Deployment", name);
}

export async function listDeployments(namespace?: string): Promise<DeploymentInfo[]> {
  const { apps, ref } = activeClients();

  const res = namespace
    ? await callK8s(ref, `list deployments in namespace ${namespace}`, () =>
        apps.listNamespacedDeployment({ namespace }),
      )
    : await callK8s(ref, "list deployments", () =>
        apps.listDeploymentForAllNamespaces(),
      );

  return res.items
    .map(summarise)
    .sort((a, b) => (b.lastRolloutAt?.getTime() ?? 0) - (a.lastRolloutAt?.getTime() ?? 0));
}

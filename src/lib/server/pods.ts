import type {
  V1Container,
  V1ContainerState,
  V1Pod,
} from "@kubernetes/client-node";
import { activeClients, callK8s } from "./kube";
import type {
  ContainerInfo,
  PodDetail,
  ResourceEvent,
  PodInfo,
  StatusTone,
} from "$lib/types";


const TERMINAL_PHASES = new Set(["Succeeded", "Failed"]);

const NODE_LOST = "NodeLost";

const ERROR_STATUSES = new Set([
  "CrashLoopBackOff",
  "CreateContainerConfigError",
  "CreateContainerError",
  "ErrImagePull",
  "ImagePullBackOff",
  "InvalidImageName",
  "Error",
  "Evicted",
  "Failed",
  "NotReady",
  "OOMKilled",
  "Unknown",
]);

const PROGRESS_STATUSES = new Set([
  "ContainerCreating",
  "Pending",
  "PodInitializing",
  "Terminating",
]);

function toneFor(status: string, ready: number, total: number): StatusTone {
  if (ERROR_STATUSES.has(status)) return "error";
  if (status.startsWith("Init:") || PROGRESS_STATUSES.has(status))
    return "warn";
  if (status === "Completed" || status === "Succeeded") return "neutral";
  if (status === "Running") return ready === total ? "ok" : "warn";
  return "neutral";
}

function newest(a: Date | null, b: Date | null): Date | null {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}

function summarise(pod: V1Pod): PodInfo {
  const spec = pod.spec;
  const status = pod.status;

  let reason = status?.phase ?? "Unknown";
  if (status?.reason) reason = status.reason;

  const initSpecs = spec?.initContainers ?? [];
  const initStatuses = status?.initContainerStatuses ?? [];

  let restarts = 0;
  let lastRestartAt: Date | null = null;
  let sidecarRestarts = 0;
  let sidecarLastRestartAt: Date | null = null;

  let initializing = false;

  for (let i = 0; i < initStatuses.length; i++) {
    const cs = initStatuses[i];
    const terminatedAt = cs.lastState?.terminated?.finishedAt
      ? new Date(cs.lastState.terminated.finishedAt)
      : null;

    restarts += cs.restartCount ?? 0;
    lastRestartAt = newest(lastRestartAt, terminatedAt);

    const isSidecar = initSpecs[i]?.restartPolicy === "Always";
    if (isSidecar) {
      sidecarRestarts += cs.restartCount ?? 0;
      sidecarLastRestartAt = newest(sidecarLastRestartAt, terminatedAt);
    }

    const terminated = cs.state?.terminated;
    const waiting = cs.state?.waiting;

    if (terminated && terminated.exitCode === 0) continue;
    if (isSidecar && cs.started) continue;

    if (terminated) {
      if (!terminated.reason) {
        reason = terminated.signal
          ? `Init:Signal:${terminated.signal}`
          : `Init:ExitCode:${terminated.exitCode}`;
      } else {
        reason = `Init:${terminated.reason}`;
      }
      initializing = true;
    } else if (waiting?.reason && waiting.reason !== "PodInitializing") {
      reason = `Init:${waiting.reason}`;
      initializing = true;
    } else {
      reason = `Init:${i}/${initSpecs.length}`;
      initializing = true;
    }
    break;
  }

  let readyCount = 0;

  if (!initializing || TERMINAL_PHASES.has(status?.phase ?? "")) {
    restarts = sidecarRestarts;
    lastRestartAt = sidecarLastRestartAt;

    let hasRunning = false;
    const statuses = status?.containerStatuses ?? [];

    for (let i = statuses.length - 1; i >= 0; i--) {
      const cs = statuses[i];
      restarts += cs.restartCount ?? 0;
      lastRestartAt = newest(
        lastRestartAt,
        cs.lastState?.terminated?.finishedAt
          ? new Date(cs.lastState.terminated.finishedAt)
          : null,
      );

      const waiting = cs.state?.waiting;
      const terminated = cs.state?.terminated;

      if (waiting?.reason) {
        reason = waiting.reason;
      } else if (terminated?.reason) {
        reason = terminated.reason;
      } else if (terminated) {
        reason = terminated.signal
          ? `Signal:${terminated.signal}`
          : `ExitCode:${terminated.exitCode}`;
      } else if (cs.ready && cs.state?.running) {
        hasRunning = true;
        readyCount++;
      }
    }

    if (reason === "Completed" && hasRunning) {
      const ready = status?.conditions?.some(
        (c) => c.type === "Ready" && c.status === "True",
      );
      reason = ready ? "Running" : "NotReady";
    }
  }

  if (pod.metadata?.deletionTimestamp) {
    reason = status?.reason === NODE_LOST ? "Unknown" : "Terminating";
  }

  const totalContainers = spec?.containers?.length ?? 0;

  return {
    name: pod.metadata?.name ?? "(unnamed)",
    namespace: pod.metadata?.namespace ?? "(unknown)",
    status: reason,
    tone: toneFor(reason, readyCount, totalContainers),
    readyCount,
    totalContainers,
    restarts,
    lastRestartAt,
    createdAt: pod.metadata?.creationTimestamp
      ? new Date(pod.metadata.creationTimestamp)
      : null,
    node: spec?.nodeName ?? null,
    podIP: status?.podIP ?? null,
  };
}

function describeState(
  state: V1ContainerState | undefined,
): { state: string; detail: string | null; tone: StatusTone } {
  if (state?.running) return { state: "Running", detail: null, tone: "ok" };

  if (state?.waiting) {
    const reason = state.waiting.reason ?? "Waiting";
    return {
      state: reason,
      detail: state.waiting.message ?? null,
      tone: ERROR_STATUSES.has(reason) ? "error" : "warn",
    };
  }

  if (state?.terminated) {
    const reason = state.terminated.reason ?? `ExitCode:${state.terminated.exitCode}`;
    return {
      state: reason,
      detail: state.terminated.message ?? null,
      tone: state.terminated.exitCode === 0 ? "neutral" : "error",
    };
  }

  return { state: "Unknown", detail: null, tone: "neutral" };
}

function quantities(map: Record<string, string> | undefined): Record<string, string> {
  return map ? { ...map } : {};
}

function describeContainers(pod: V1Pod): ContainerInfo[] {
  const statuses = new Map(
    [
      ...(pod.status?.initContainerStatuses ?? []),
      ...(pod.status?.containerStatuses ?? []),
    ].map((cs) => [cs.name, cs]),
  );

  const build = (spec: V1Container, isInit: boolean): ContainerInfo => {
    const cs = statuses.get(spec.name);
    const described = describeState(cs?.state);
    const terminated = cs?.lastState?.terminated;

    return {
      name: spec.name,
      image: spec.image ?? "(unknown)",
      isInit,
      ready: cs?.ready ?? false,
      started: cs?.started ?? false,
      restarts: cs?.restartCount ?? 0,
      state: described.state,
      stateDetail: described.detail,
      tone: described.tone,
      startedAt: cs?.state?.running?.startedAt
        ? new Date(cs.state.running.startedAt)
        : null,
      lastTerminated: terminated
        ? {
            reason: terminated.reason ?? `ExitCode:${terminated.exitCode}`,
            exitCode: terminated.exitCode ?? null,
            finishedAt: terminated.finishedAt ? new Date(terminated.finishedAt) : null,
          }
        : null,
      ports: (spec.ports ?? []).map((p) =>
        [p.containerPort, p.protocol].filter(Boolean).join("/"),
      ),
      requests: quantities(spec.resources?.requests),
      limits: quantities(spec.resources?.limits),
    };
  };

  return [
    ...(pod.spec?.initContainers ?? []).map((c) => build(c, true)),
    ...(pod.spec?.containers ?? []).map((c) => build(c, false)),
  ];
}

export async function getPod(namespace: string, name: string): Promise<PodDetail> {
  const { core, ref } = activeClients();

  const pod = await callK8s(ref, `read pod ${name}`, () =>
    core.readNamespacedPod({ namespace, name }),
  );

  const owner = (pod.metadata?.ownerReferences ?? []).find((o) => o.controller);

  return {
    ...summarise(pod),
    hostIP: pod.status?.hostIP ?? null,
    qosClass: pod.status?.qosClass ?? null,
    serviceAccount: pod.spec?.serviceAccountName ?? null,
    restartPolicy: pod.spec?.restartPolicy ?? null,
    startTime: pod.status?.startTime ? new Date(pod.status.startTime) : null,
    owner: owner ? { kind: owner.kind, name: owner.name } : null,
    labels: pod.metadata?.labels ?? {},
    annotations: pod.metadata?.annotations ?? {},
    containers: describeContainers(pod),
    conditions: (pod.status?.conditions ?? []).map((c) => ({
      type: c.type,
      status: c.status,
      reason: c.reason ?? null,
      message: c.message ?? null,
    })),
    tolerations: (pod.spec?.tolerations ?? []).map((t, i) => ({
      id: `${t.key ?? "*"}-${t.effect ?? "*"}-${i}`,
      key: t.key ?? null,
      value: t.value ?? null,
      operator: t.operator ?? null,
      effect: t.effect ?? null,
      seconds: t.tolerationSeconds ?? null,
    })),
  };
}

export async function listPodEvents(
  namespace: string,
  name: string,
): Promise<ResourceEvent[]> {
  return listEventsFor(namespace, "Pod", name);
}

export async function listPodsBySelector(
  namespace: string,
  labelSelector: string,
): Promise<PodInfo[]> {
  const { core, ref } = activeClients();

  const res = await callK8s(ref, `list pods in namespace ${namespace}`, () =>
    core.listNamespacedPod({ namespace, labelSelector }),
  );

  return res.items.map(summarise).sort((a, b) => a.name.localeCompare(b.name));
}

export async function readPodLogs(input: {
  namespace: string;
  pod: string;
  container?: string;
  tailLines: number;
  previous: boolean;
}): Promise<string> {
  const { core, ref } = activeClients();

  return callK8s(ref, `read logs for pod ${input.pod}`, () =>
    core.readNamespacedPodLog({
      namespace: input.namespace,
      name: input.pod,
      container: input.container,
      tailLines: input.tailLines,
      previous: input.previous,
      timestamps: true,
    }),
  );
}

export async function listEventsFor(
  namespace: string,
  kind: string,
  name: string,
): Promise<ResourceEvent[]> {
  const { core, ref } = activeClients();

  const res = await callK8s(ref, `list events for ${kind.toLowerCase()} ${name}`, () =>
    core.listNamespacedEvent({
      namespace,
      fieldSelector: `involvedObject.name=${name},involvedObject.kind=${kind}`,
    }),
  );

  return res.items
    .map((e): ResourceEvent => {
      const last = e.lastTimestamp ?? e.eventTime ?? e.firstTimestamp;
      const first = e.firstTimestamp ?? e.eventTime ?? e.lastTimestamp;

      return {
        id: e.metadata?.uid ?? `${e.reason}-${e.metadata?.name}`,
        type: e.type ?? "Normal",
        reason: e.reason ?? "-",
        message: e.message ?? "",
        count: e.count ?? 1,
        firstAt: first ? new Date(first) : null,
        lastAt: last ? new Date(last) : null,
        source: e.source?.component ?? e.reportingComponent ?? "-",
      };
    })
    .sort((a, b) => (b.lastAt?.getTime() ?? 0) - (a.lastAt?.getTime() ?? 0));
}

export async function listPods(namespace?: string): Promise<PodInfo[]> {
  const { core, ref } = activeClients();

  const res = namespace
    ? await callK8s(ref, `list pods in namespace ${namespace}`, () =>
        core.listNamespacedPod({ namespace }),
      )
    : await callK8s(ref, "list pods", () => core.listPodForAllNamespaces());

  return res.items
    .map(summarise)
    .sort(
      (a, b) =>
        a.namespace.localeCompare(b.namespace) || a.name.localeCompare(b.name),
    );
}

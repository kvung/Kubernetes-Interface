import type { V1Pod } from "@kubernetes/client-node";
import { activeClients, callK8s } from "./kube";
import type { PodInfo, StatusTone } from "$lib/types";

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

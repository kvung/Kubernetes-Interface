export type StatusLabel = {
  label: string;
  hint: string;
};

const DEPLOYMENT_STATUS: Record<string, StatusLabel> = {
  Available: {
    label: "Available",
    hint: "All replicas are ready and serving traffic.",
  },
  Progressing: {
    label: "Rolling out",
    hint: "A rollout is under way - some replicas are not yet updated, ready or available.",
  },
  ProgressDeadlineExceeded: {
    label: "Stalled",
    hint: "ProgressDeadlineExceeded - the rollout made no progress within spec.progressDeadlineSeconds. Pods are usually failing to schedule, pull an image or pass their probes.",
  },
  MinimumReplicasUnavailable: {
    label: "Unavailable",
    hint: "MinimumReplicasUnavailable - fewer replicas are available than the deployment requires.",
  },
  ReplicaSetCreateError: {
    label: "Create failed",
    hint: "ReplicaSetCreateError - Kubernetes could not create the ReplicaSet for this deployment.",
  },
  "Scaled to zero": {
    label: "Scaled to 0",
    hint: "spec.replicas is 0, so no pods are expected to run.",
  },
};

export function describeDeploymentStatus(status: string): StatusLabel {
  return DEPLOYMENT_STATUS[status] ?? { label: status, hint: status };
}

const POD_STATUS: Record<string, string> = {
  Running: "All containers are running and passing their probes.",
  Pending:
    "The pod has been accepted but is not running yet - usually waiting to be scheduled or for images to pull.",
  ContainerCreating: "The kubelet is creating the containers.",
  PodInitializing: "Init containers are still running.",
  Terminating: "The pod is being deleted and is running its shutdown sequence.",
  Completed: "All containers exited successfully.",
  CrashLoopBackOff:
    "A container keeps exiting and Kubernetes is waiting longer between each restart.",
  ImagePullBackOff:
    "The image could not be pulled; Kubernetes is backing off before retrying. Usually a wrong tag or missing registry credentials.",
  ErrImagePull: "Pulling the container image failed.",
  CreateContainerConfigError:
    "The container config is invalid - typically a missing ConfigMap or Secret referenced by env or volumes.",
  CreateContainerError: "The container could not be created.",
  InvalidImageName: "The image reference is not a valid name.",
  OOMKilled: "A container exceeded its memory limit and was killed.",
  Error: "A container exited with a non-zero status.",
  Evicted: "The node reclaimed resources and evicted this pod.",
  NotReady: "Containers are running but not passing their readiness probes.",
  Unknown: "The node stopped reporting, so the pod state cannot be determined.",
};

export function describePodStatus(status: string): string {
  if (POD_STATUS[status]) return POD_STATUS[status];
  if (status.startsWith("Init:")) {
    return `Init containers are still running (${status}).`;
  }
  return status;
}

export type ContextRef = {
  id: string;
  env: string;
  file: string;
  context: string;
  cluster: string;
  user: string;
  server: string;
  protected: boolean;
  isDefault: boolean;
};

export type ContextList = {
  contexts: ContextRef[];
  activeId: string;
};

export type NamespaceInfo = {
  name: string;
  phase: string;
  undeletable: boolean;
  labels: Record<string, string>;
  createdAt: Date | null;
};

export type ReadOnlyReason = "immutable" | "service-account-token" | null;

export type SecretSummary = {
  name: string;
  type: string;
  keys: string[];
  totalBytes: number;
  readOnlyReason: ReadOnlyReason;
  noise: boolean;
};

export type SecretEntry = {
  key: string;
  kind: "text" | "binary";
  value: string;
  bytes: number;
};

export type SecretDetail = {
  namespace: string;
  name: string;
  type: string;
  resourceVersion: string;
  readOnlyReason: ReadOnlyReason;
  entries: SecretEntry[];
  labels: Record<string, string>;
  annotations: Record<string, string>;
};

export type StatusTone = "ok" | "warn" | "error" | "neutral";

export type PodInfo = {
  name: string;
  namespace: string;
  status: string;
  tone: StatusTone;
  readyCount: number;
  totalContainers: number;
  restarts: number;
  lastRestartAt: Date | null;
  createdAt: Date | null;
  node: string | null;
  podIP: string | null;
};

export type ContainerInfo = {
  name: string;
  image: string;
  isInit: boolean;
  ready: boolean;
  started: boolean;
  restarts: number;
  state: string;
  stateDetail: string | null;
  tone: StatusTone;
  startedAt: Date | null;
  lastTerminated: {
    reason: string;
    exitCode: number | null;
    finishedAt: Date | null;
  } | null;
  ports: string[];
  requests: Record<string, string>;
  limits: Record<string, string>;
};

export type PodCondition = {
  type: string;
  status: string;
  reason: string | null;
  message: string | null;
};

export type TolerationInfo = {
  id: string;
  key: string | null;
  value: string | null;
  operator: string | null;
  effect: string | null;
  seconds: number | null;
};

export type PodDetail = PodInfo & {
  hostIP: string | null;
  qosClass: string | null;
  serviceAccount: string | null;
  restartPolicy: string | null;
  startTime: Date | null;
  owner: { kind: string; name: string } | null;
  labels: Record<string, string>;
  annotations: Record<string, string>;
  containers: ContainerInfo[];
  conditions: PodCondition[];
  tolerations: TolerationInfo[];
};

export type ResourceEvent = {
  id: string;
  type: string;
  reason: string;
  message: string;
  count: number;
  firstAt: Date | null;
  lastAt: Date | null;
  source: string;
};

export type NodeResource = {
  used: number | null;
  requested: number;
  limit: number;
  allocatable: number;
  capacity: number;
};

export type NodeInfo = {
  name: string;
  status: string;
  tone: StatusTone;
  schedulable: boolean;
  roles: string[];
  internalIP: string | null;
  externalIP: string | null;
  version: string;
  createdAt: Date | null;
  cpu: NodeResource;
  memory: NodeResource;
  pods: { used: number; allocatable: number };
};

export type NodeCondition = {
  type: string;
  status: string;
  reason: string | null;
  message: string | null;
  lastTransitionAt: Date | null;
  healthy: boolean;
};

export type NodeSystemInfo = {
  architecture: string;
  operatingSystem: string;
  osImage: string;
  kernelVersion: string;
  containerRuntime: string;
  kubeletVersion: string;
  kubeProxyVersion: string;
  machineID: string;
  systemUUID: string;
  bootID: string;
};

export type NodeTaint = {
  id: string;
  key: string;
  value: string | null;
  effect: string;
};

export type NodeDetail = NodeInfo & {
  hostname: string | null;
  readySince: Date | null;
  storage: NodeResource;
  labels: Record<string, string>;
  annotations: Record<string, string>;
  conditions: NodeCondition[];
  taints: NodeTaint[];
  system: NodeSystemInfo;
  podCount: number;
};

export type NodeList = {
  nodes: NodeInfo[];
  metricsAvailable: boolean;
};

export type DeploymentCondition = {
  type: string;
  status: string;
  reason: string | null;
  message: string | null;
  lastUpdateAt: Date | null;
  lastTransitionAt: Date | null;
  healthy: boolean;
};

export type ContainerSpec = {
  name: string;
  image: string;
  isInit: boolean;
  imagePullPolicy: string;
  ports: string[];
  command: string[];
  args: string[];
  requests: Record<string, string>;
  limits: Record<string, string>;
  envCount: number;
  envFrom: string[];
  mounts: { name: string; path: string; readOnly: boolean }[];
  probes: string[];
};

export type DeploymentRevision = {
  id: string;
  revision: number;
  name: string;
  images: string[];
  desired: number;
  ready: number;
  createdAt: Date | null;
  current: boolean;
  changeCause: string | null;
};

export type DeploymentDetail = DeploymentInfo & {
  revision: number | null;
  paused: boolean;
  selector: Record<string, string>;
  maxSurge: string | null;
  maxUnavailable: string | null;
  minReadySeconds: number;
  progressDeadlineSeconds: number | null;
  revisionHistoryLimit: number | null;
  labels: Record<string, string>;
  annotations: Record<string, string>;
  conditions: DeploymentCondition[];
  containers: ContainerSpec[];
  revisions: DeploymentRevision[];
};

export type DeploymentInfo = {
  name: string;
  namespace: string;
  status: string;
  tone: StatusTone;
  desired: number;
  ready: number;
  updated: number;
  available: number;
  images: string[];
  strategy: string;
  lastRolloutAt: Date | null;
  createdAt: Date | null;
};

export type MetricPoint = { at: Date; value: number };

export type MetricLine = {
  name: string;
  points: MetricPoint[];
};

export type MetricSeries = {
  key: string;
  label: string;
  unit: "millicores" | "bytes" | "bytesPerSecond";
  lines: MetricLine[];
};

export type LogRequest = {
  namespace: string;
  pod: string;
  container?: string;
  tailLines: number;
  previous: boolean;
};

export type StatefulSetInfo = {
  name: string;
  namespace: string;
  status: string;
  tone: StatusTone;
  desired: number;
  ready: number;
  current: number;
  updated: number;
  available: number;
  images: string[];
  serviceName: string | null;
  updateStrategy: string;
  createdAt: Date | null;
};

export type VolumeClaimTemplate = {
  name: string;
  storage: string | null;
  accessModes: string[];
  storageClass: string | null;
};

export type ControllerRevisionInfo = {
  id: string;
  name: string;
  revision: number;
  images: string[];
  createdAt: Date | null;
  current: boolean;
  pending: boolean;
};

export type StatefulSetDetail = StatefulSetInfo & {
  podManagementPolicy: string;
  partition: number | null;
  revisionHistoryLimit: number | null;
  minReadySeconds: number;
  currentRevision: string | null;
  updateRevision: string | null;
  selector: Record<string, string>;
  labels: Record<string, string>;
  annotations: Record<string, string>;
  containers: ContainerSpec[];
  volumeClaims: VolumeClaimTemplate[];
  conditions: DeploymentCondition[];
  revisions: ControllerRevisionInfo[];
};

export type DaemonSetInfo = {
  name: string;
  namespace: string;
  status: string;
  tone: StatusTone;
  desired: number;
  current: number;
  ready: number;
  updated: number;
  available: number;
  misscheduled: number;
  images: string[];
  updateStrategy: string;
  createdAt: Date | null;
};

export type DaemonSetDetail = DaemonSetInfo & {
  maxUnavailable: string | null;
  maxSurge: string | null;
  revisionHistoryLimit: number | null;
  minReadySeconds: number;
  nodeSelector: Record<string, string>;
  hostNetwork: boolean;
  selector: Record<string, string>;
  labels: Record<string, string>;
  annotations: Record<string, string>;
  containers: ContainerSpec[];
  tolerations: TolerationInfo[];
  conditions: DeploymentCondition[];
  revisions: ControllerRevisionInfo[];
};

export type ClusterEvent = ResourceEvent & {
  namespace: string;
  objectKind: string;
  objectName: string;
  href: string | null;
};

export type HealthCount = {
  healthy: number;
  total: number;
};

export type ClusterOverview = {
  nodes: HealthCount;
  namespaces: number;
  pods: { ready: number; notReady: number; failing: number; total: number };
  deployments: HealthCount;
  statefulSets: HealthCount;
  daemonSets: HealthCount;
  warnings: number;
};

export type WorkloadKind = "Deployment" | "StatefulSet" | "DaemonSet";

export type SecretReference =
  | { via: "envFrom"; container: string; optional: boolean }
  | {
      via: "env";
      container: string;
      envVar: string;
      key: string;
      optional: boolean;
    }
  | { via: "volume"; volume: string; mounts: string[]; optional: boolean }
  | { via: "projected"; volume: string; mounts: string[]; optional: boolean }
  | { via: "imagePullSecret" };

export type Consumer = {
  kind: WorkloadKind;
  name: string;
  namespace: string;
  references: SecretReference[];
};

export type RolloutState = {
  kind: WorkloadKind;
  name: string;
  desired: number;
  updated: number;
  ready: number;
  available: number;
  rolling: boolean;
  restartedAt: string | null;
  message: string;
};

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

export type PodEvent = {
  id: string;
  type: string;
  reason: string;
  message: string;
  count: number;
  firstAt: Date | null;
  lastAt: Date | null;
  source: string;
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

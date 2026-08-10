import { env } from "$env/dynamic/private";
import { activeClients } from "./kube";
import { kubeConfigFor } from "./kube";
import { apiServerUrl, getJson } from "./proxy";
import type { MetricSeries } from "$lib/types";

const PROM_NAMESPACE = env.PROMETHEUS_NAMESPACE ?? "monitoring";
const PROM_SERVICE = env.PROMETHEUS_SERVICE ?? "kube-prometheus-stack-prometheus";
const PROM_PORT = env.PROMETHEUS_PORT ?? "9090";

type RangeResponse = {
  status?: string;
  data?: { result?: Array<{ values?: Array<[number, string]> }> };
};

function proxyPath(path: string): string {
  return `/api/v1/namespaces/${PROM_NAMESPACE}/services/${PROM_SERVICE}:${PROM_PORT}/proxy${path}`;
}

async function queryRange(
  promql: string,
  minutes: number,
  step: number,
): Promise<Array<{ at: Date; value: number }> | null> {
  const { ref } = activeClients();

  const end = Math.floor(Date.now() / 1000);
  const start = end - minutes * 60;

  const search = new URLSearchParams({
    query: promql,
    start: String(start),
    end: String(end),
    step: String(step),
  });

  const url = apiServerUrl(ref, `${proxyPath("/api/v1/query_range")}?${search}`);
  if (!url) return null;

  try {
    const body = (await getJson(kubeConfigFor(ref), url)) as RangeResponse;
    if (body.status !== "success") return null;

    const values = body.data?.result?.[0]?.values ?? [];
    return values.map(([at, value]) => ({ at: new Date(at * 1000), value: Number(value) }));
  } catch {
    return null;
  }
}

export async function podMetrics(
  namespace: string,
  podNames: string[],
  minutes = 60,
): Promise<MetricSeries[]> {
  if (podNames.length === 0) return [];

  const match = podNames.map((n) => n.replace(/[.\\+*?()|[\]{}^$]/g, "\\$&")).join("|");

  const containers = `namespace="${namespace}",pod=~"${match}",container!=""`;
  const podScope = `namespace="${namespace}",pod=~"${match}"`;
  const step = Math.max(30, Math.round((minutes * 60) / 60));

  const [cpu, memory, rx, tx, reads, writes] = await Promise.all([
    queryRange(
      `sum(rate(container_cpu_usage_seconds_total{${containers}}[5m])) * 1000`,
      minutes,
      step,
    ),
    queryRange(`sum(container_memory_working_set_bytes{${containers}})`, minutes, step),
    queryRange(
      `sum(rate(container_network_receive_bytes_total{${podScope}}[5m]))`,
      minutes,
      step,
    ),
    queryRange(
      `sum(rate(container_network_transmit_bytes_total{${podScope}}[5m]))`,
      minutes,
      step,
    ),
    queryRange(`sum(rate(container_fs_reads_bytes_total{${containers}}[5m]))`, minutes, step),
    queryRange(`sum(rate(container_fs_writes_bytes_total{${containers}}[5m]))`, minutes, step),
  ]);

  const series: MetricSeries[] = [];

  if (cpu) {
    series.push({
      key: "cpu",
      label: "CPU",
      unit: "millicores",
      lines: [{ name: "Usage", points: cpu }],
    });
  }

  if (memory) {
    series.push({
      key: "memory",
      label: "Memory",
      unit: "bytes",
      lines: [{ name: "Working set", points: memory }],
    });
  }

  if (rx || tx) {
    series.push({
      key: "network",
      label: "Network",
      unit: "bytesPerSecond",
      lines: [
        { name: "In", points: rx ?? [] },
        { name: "Out", points: tx ?? [] },
      ],
    });
  }

  if (reads || writes) {
    series.push({
      key: "filesystem",
      label: "Filesystem",
      unit: "bytesPerSecond",
      lines: [
        { name: "Read", points: reads ?? [] },
        { name: "Write", points: writes ?? [] },
      ],
    });
  }

  return series;
}

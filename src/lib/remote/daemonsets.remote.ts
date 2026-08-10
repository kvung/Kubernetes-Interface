import * as v from "valibot";
import { command, query } from "$app/server";
import * as daemonsets from "$server/daemonsets";
import * as metrics from "$server/metrics";

const dnsLabel = v.pipe(
  v.string(),
  v.regex(/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/),
  v.maxLength(63),
);

const dnsSubdomain = v.pipe(
  v.string(),
  v.regex(/^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/),
  v.maxLength(253),
);

const setRef = v.object({ namespace: dnsLabel, name: dnsSubdomain });

export const listDaemonSets = query(v.optional(dnsLabel), (namespace) =>
  daemonsets.listDaemonSets(namespace),
);

export const getDaemonSet = query(setRef, ({ namespace, name }) =>
  daemonsets.getDaemonSet(namespace, name),
);

export const listDaemonSetPods = query(setRef, ({ namespace, name }) =>
  daemonsets.listDaemonSetPods(namespace, name),
);

export const listDaemonSetEvents = query(setRef, ({ namespace, name }) =>
  daemonsets.listDaemonSetEvents(namespace, name),
);

export const daemonSetMetrics = query(
  v.object({ namespace: dnsLabel, name: dnsSubdomain, minutes: v.number() }),
  async ({ namespace, name, minutes }) => {
    const pods = await daemonsets.listDaemonSetPods(namespace, name);
    return metrics.podMetrics(
      namespace,
      pods.map((p) => p.name),
      minutes,
    );
  },
);

export const restartDaemonSet = command(setRef, async ({ namespace, name }) => {
  await daemonsets.restartDaemonSet(namespace, name);
  await getDaemonSet({ namespace, name }).refresh();
  await listDaemonSetPods({ namespace, name }).refresh();
});

export const rollbackDaemonSet = command(
  v.object({ namespace: dnsLabel, name: dnsSubdomain, revision: v.number() }),
  async ({ namespace, name, revision }) => {
    await daemonsets.rollbackDaemonSet(namespace, name, revision);
    await getDaemonSet({ namespace, name }).refresh();
    await listDaemonSetPods({ namespace, name }).refresh();
  },
);

import * as v from "valibot";
import { command, query } from "$app/server";
import * as metrics from "$server/metrics";
import * as statefulsets from "$server/statefulsets";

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

export const listStatefulSets = query(v.optional(dnsLabel), (namespace) =>
  statefulsets.listStatefulSets(namespace),
);

export const getStatefulSet = query(setRef, ({ namespace, name }) =>
  statefulsets.getStatefulSet(namespace, name),
);

export const listStatefulSetPods = query(setRef, ({ namespace, name }) =>
  statefulsets.listStatefulSetPods(namespace, name),
);

export const listStatefulSetEvents = query(setRef, ({ namespace, name }) =>
  statefulsets.listStatefulSetEvents(namespace, name),
);

export const statefulSetMetrics = query(
  v.object({ namespace: dnsLabel, name: dnsSubdomain, minutes: v.number() }),
  async ({ namespace, name, minutes }) => {
    const pods = await statefulsets.listStatefulSetPods(namespace, name);
    return metrics.podMetrics(
      namespace,
      pods.map((p) => p.name),
      minutes,
    );
  },
);

export const rollbackStatefulSet = command(
  v.object({ namespace: dnsLabel, name: dnsSubdomain, revision: v.number() }),
  async ({ namespace, name, revision }) => {
    await statefulsets.rollbackStatefulSet(namespace, name, revision);
    await getStatefulSet({ namespace, name }).refresh();
    await listStatefulSetPods({ namespace, name }).refresh();
  },
);

export const restartStatefulSet = command(setRef, async ({ namespace, name }) => {
  await statefulsets.restartStatefulSet(namespace, name);
  await getStatefulSet({ namespace, name }).refresh();
  await listStatefulSetPods({ namespace, name }).refresh();
});

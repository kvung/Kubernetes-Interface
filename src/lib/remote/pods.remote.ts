import * as v from "valibot";
import { query } from "$app/server";
import * as pods from "$server/pods";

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

const podRef = v.object({ namespace: dnsLabel, name: dnsSubdomain });

export const listPods = query(v.optional(dnsLabel), (namespace) =>
  pods.listPods(namespace),
);

export const getPod = query(podRef, ({ namespace, name }) =>
  pods.getPod(namespace, name),
);

export const listPodEvents = query(podRef, ({ namespace, name }) =>
  pods.listPodEvents(namespace, name),
);

export const readPodLogs = query(
  v.object({
    namespace: dnsLabel,
    pod: dnsSubdomain,
    container: v.optional(dnsSubdomain),
    tailLines: v.pipe(v.number(), v.minValue(1), v.maxValue(5000)),
    previous: v.boolean(),
  }),
  (input) => pods.readPodLogs(input),
);

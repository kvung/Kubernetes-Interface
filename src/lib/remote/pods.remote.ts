import * as v from "valibot";
import { query } from "$app/server";
import * as pods from "$server/pods";

const dnsLabel = v.pipe(
  v.string(),
  v.regex(/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/),
  v.maxLength(63),
);

export const listPods = query(v.optional(dnsLabel), (namespace) =>
  pods.listPods(namespace),
);

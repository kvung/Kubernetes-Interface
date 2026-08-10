import * as v from "valibot";
import { query } from "$app/server";
import * as nodes from "$server/nodes";

const nodeName = v.pipe(
  v.string(),
  v.regex(/^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/),
  v.maxLength(253),
);

export const listNodes = query(nodes.listNodes);

export const getNode = query(nodeName, (name) => nodes.getNode(name));

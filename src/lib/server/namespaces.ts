import { error } from "@sveltejs/kit";
import { activeClients, callK8s } from "./kube";
import { isSystemNamespace } from "$utils/namespaces";
import type { NamespaceInfo } from "$lib/types";

const isUndeletable = isSystemNamespace;

export async function listNamespaces(): Promise<NamespaceInfo[]> {
  const { core, ref } = activeClients();

  const res = await callK8s(ref, "list namespaces", () => core.listNamespace());

  return res.items
    .map((ns) => ({
      name: ns.metadata?.name ?? "(unnamed)",
      phase: ns.status?.phase ?? "Unknown",
      undeletable: isUndeletable(ns.metadata?.name ?? ""),
      labels: ns.metadata?.labels ?? {},
      createdAt: ns.metadata?.creationTimestamp
        ? new Date(ns.metadata.creationTimestamp)
        : null,
    }))
    .filter((ns) => ns.phase === "Active" || ns.phase === "Terminating")
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createNamespace(name: string): Promise<NamespaceInfo> {
  const { core, ref } = activeClients();

  const created = await callK8s(ref, `create namespace ${name}`, () =>
    core.createNamespace({ body: { metadata: { name } } }),
  );

  return {
    name: created.metadata?.name ?? name,
    phase: created.status?.phase ?? "Active",
    undeletable: isUndeletable(name),
    labels: created.metadata?.labels ?? {},
    createdAt: created.metadata?.creationTimestamp
      ? new Date(created.metadata.creationTimestamp)
      : null,
  };
}

export async function deleteNamespace(name: string): Promise<void> {
  if (isUndeletable(name)) {
    error(400, {
      message: `Namespace ${name} cannot be deleted from here.`,
      hint: "Deleting a core Kubernetes namespace would break the cluster, so this tool refuses to do it.",
    });
  }

  const { core, ref } = activeClients();

  await callK8s(ref, `delete namespace ${name}`, () =>
    core.deleteNamespace({ name }),
  );
}

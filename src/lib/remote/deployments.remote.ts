import * as v from "valibot";
import { command, query } from "$app/server";
import * as deployments from "$server/deployments";
import * as metrics from "$server/metrics";
import * as workloads from "$server/workloads";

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

const deploymentRef = v.object({ namespace: dnsLabel, name: dnsSubdomain });

export const listDeployments = query(v.optional(dnsLabel), (namespace) =>
  deployments.listDeployments(namespace),
);

export const getDeployment = query(deploymentRef, ({ namespace, name }) =>
  deployments.getDeployment(namespace, name),
);

export const listDeploymentPods = query(deploymentRef, ({ namespace, name }) =>
  deployments.listDeploymentPods(namespace, name),
);

export const listDeploymentEvents = query(deploymentRef, ({ namespace, name }) =>
  deployments.listDeploymentEvents(namespace, name),
);

export const deploymentMetrics = query(
  v.object({ namespace: dnsLabel, name: dnsSubdomain, minutes: v.number() }),
  async ({ namespace, name, minutes }) => {
    const pods = await deployments.listDeploymentPods(namespace, name);
    return metrics.podMetrics(
      namespace,
      pods.map((p) => p.name),
      minutes,
    );
  },
);

export const rollbackDeployment = command(
  v.object({ namespace: dnsLabel, name: dnsSubdomain, revision: v.number() }),
  async ({ namespace, name, revision }) => {
    await deployments.rollbackDeployment(namespace, name, revision);
    await getDeployment({ namespace, name }).refresh();
    await listDeploymentPods({ namespace, name }).refresh();
  },
);

export const restartDeployment = command(deploymentRef, async ({ namespace, name }) => {
  await workloads.restartWorkload("Deployment", namespace, name, new Date().toISOString());
  await getDeployment({ namespace, name }).refresh();
  await listDeploymentPods({ namespace, name }).refresh();
});

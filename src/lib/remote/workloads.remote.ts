import * as v from 'valibot';
import { command, query } from '$app/server';
import * as workloads from '$server/workloads';

const dnsLabel = v.pipe(v.string(), v.regex(/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/), v.maxLength(63));
const dnsSubdomain = v.pipe(
	v.string(),
	v.regex(/^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/),
	v.maxLength(253)
);
const workloadKind = v.picklist(['Deployment', 'StatefulSet', 'DaemonSet']);

const workloadRef = v.object({ kind: workloadKind, namespace: dnsLabel, name: dnsSubdomain });

export const findConsumers = query(
	v.object({ namespace: dnsLabel, secretName: dnsSubdomain }),
	({ namespace, secretName }) => workloads.findConsumers(namespace, secretName)
);

export const listRestartable = query(dnsLabel, (namespace) => workloads.listRestartable(namespace));

export const rolloutStatus = query(workloadRef, ({ kind, namespace, name }) =>
	workloads.rolloutStatus(kind, namespace, name)
);

export const restartWorkload = command(workloadRef, async ({ kind, namespace, name }) => {
	const state = await workloads.restartWorkload(kind, namespace, name, new Date().toISOString());

	await rolloutStatus({ kind, namespace, name }).set(state);

	return state;
});

import { error } from '@sveltejs/kit';
import {
	PatchStrategy,
	setHeaderOptions,
	type V1DaemonSet,
	type V1Deployment,
	type V1PodSpec,
	type V1StatefulSet
} from '@kubernetes/client-node';
import { activeClients, callK8s, type KubeClients } from './kube';
import type { Consumer, RolloutState, SecretReference, WorkloadKind } from '$lib/types';

const RESTART_ANNOTATION = 'kubectl.kubernetes.io/restarted-at';

type Workload = V1Deployment | V1StatefulSet | V1DaemonSet;

function referencesIn(spec: V1PodSpec | undefined, secretName: string): SecretReference[] {
	if (!spec) return [];

	const refs: SecretReference[] = [];
	const containers = [...(spec.initContainers ?? []), ...(spec.containers ?? [])];

	for (const container of containers) {
		const name = container.name ?? '(unnamed)';

		for (const source of container.envFrom ?? []) {
			if (source.secretRef?.name === secretName) {
				refs.push({
					via: 'envFrom',
					container: name,
					optional: source.secretRef.optional === true
				});
			}
		}

		for (const variable of container.env ?? []) {
			const selector = variable.valueFrom?.secretKeyRef;
			if (selector?.name === secretName) {
				refs.push({
					via: 'env',
					container: name,
					envVar: variable.name,
					key: selector.key,
					optional: selector.optional === true
				});
			}
		}
	}

	const mountsOf = (volumeName: string) =>
		containers.flatMap((c) =>
			(c.volumeMounts ?? [])
				.filter((m) => m.name === volumeName)
				.map((m) => `${c.name ?? '(unnamed)'}:${m.mountPath}`)
		);

	for (const volume of spec.volumes ?? []) {
		if (volume.secret?.secretName === secretName) {
			refs.push({
				via: 'volume',
				volume: volume.name,
				mounts: mountsOf(volume.name),
				optional: volume.secret.optional === true
			});
		}

		for (const source of volume.projected?.sources ?? []) {
			if (source.secret?.name === secretName) {
				refs.push({
					via: 'projected',
					volume: volume.name,
					mounts: mountsOf(volume.name),
					optional: source.secret.optional === true
				});
			}
		}
	}

	for (const pullSecret of spec.imagePullSecrets ?? []) {
		if (pullSecret.name === secretName) refs.push({ via: 'imagePullSecret' });
	}

	return refs;
}

async function listWorkloads(
	clients: KubeClients,
	namespace: string
): Promise<Array<{ kind: WorkloadKind; item: Workload }>> {
	const { apps, ref } = clients;

	const [deployments, statefulSets, daemonSets] = await Promise.all([
		callK8s(ref, `list deployments in ${namespace}`, () =>
			apps.listNamespacedDeployment({ namespace })
		),
		callK8s(ref, `list statefulsets in ${namespace}`, () =>
			apps.listNamespacedStatefulSet({ namespace })
		),
		callK8s(ref, `list daemonsets in ${namespace}`, () =>
			apps.listNamespacedDaemonSet({ namespace })
		)
	]);

	return [
		...deployments.items.map((item) => ({ kind: 'Deployment' as const, item })),
		...statefulSets.items.map((item) => ({ kind: 'StatefulSet' as const, item })),
		...daemonSets.items.map((item) => ({ kind: 'DaemonSet' as const, item }))
	];
}

export async function findConsumers(namespace: string, secretName: string): Promise<Consumer[]> {
	const clients = activeClients();
	const workloads = await listWorkloads(clients, namespace);

	return workloads
		.map(({ kind, item }) => ({
			kind,
			name: item.metadata?.name ?? '(unnamed)',
			namespace,
			references: referencesIn(item.spec?.template?.spec, secretName)
		}))
		.filter((consumer) => consumer.references.length > 0)
		.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
}

export async function listRestartable(
	namespace: string
): Promise<Array<{ kind: WorkloadKind; name: string }>> {
	const clients = activeClients();
	const workloads = await listWorkloads(clients, namespace);

	return workloads
		.map(({ kind, item }) => ({ kind, name: item.metadata?.name ?? '(unnamed)' }))
		.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
}

async function readWorkload(
	clients: KubeClients,
	kind: WorkloadKind,
	namespace: string,
	name: string
): Promise<Workload> {
	const { apps, ref } = clients;
	const what = `read ${kind.toLowerCase()} ${name}`;

	if (kind === 'Deployment') {
		return callK8s(ref, what, () => apps.readNamespacedDeployment({ namespace, name }));
	}
	if (kind === 'StatefulSet') {
		return callK8s(ref, what, () => apps.readNamespacedStatefulSet({ namespace, name }));
	}
	return callK8s(ref, what, () => apps.readNamespacedDaemonSet({ namespace, name }));
}

export async function restartWorkload(
	kind: WorkloadKind,
	namespace: string,
	name: string,
	restartedAt: string
): Promise<RolloutState> {
	const clients = activeClients();
	const { apps, ref } = clients;

	const body = {
		spec: { template: { metadata: { annotations: { [RESTART_ANNOTATION]: restartedAt } } } }
	};
	const options = setHeaderOptions('Content-Type', PatchStrategy.StrategicMergePatch);
	const what = `restart ${kind.toLowerCase()} ${name}`;

	if (kind === 'Deployment') {
		await callK8s(ref, what, () =>
			apps.patchNamespacedDeployment({ namespace, name, body }, options)
		);
	} else if (kind === 'StatefulSet') {
		await callK8s(ref, what, () =>
			apps.patchNamespacedStatefulSet({ namespace, name, body }, options)
		);
	} else if (kind === 'DaemonSet') {
		await callK8s(ref, what, () =>
			apps.patchNamespacedDaemonSet({ namespace, name, body }, options)
		);
	} else {
		error(400, { message: `Cannot restart unsupported workload kind "${String(kind)}".` });
	}

	return rolloutStatus(kind, namespace, name);
}

export async function rolloutStatus(
	kind: WorkloadKind,
	namespace: string,
	name: string
): Promise<RolloutState> {
	const clients = activeClients();
	const workload = await readWorkload(clients, kind, namespace, name);

	const restartedAt = workload.spec?.template?.metadata?.annotations?.[RESTART_ANNOTATION] ?? null;

	const generation = workload.metadata?.generation ?? 0;
	const observed = workload.status?.observedGeneration ?? 0;

	if (kind === 'DaemonSet') {
		const status = (workload as V1DaemonSet).status;
		const desired = status?.desiredNumberScheduled ?? 0;
		const updated = status?.updatedNumberScheduled ?? 0;
		const ready = status?.numberReady ?? 0;
		const available = status?.numberAvailable ?? 0;
		const rolling = observed < generation || updated < desired || available < desired;

		return {
			kind,
			name,
			desired,
			updated,
			ready,
			available,
			rolling,
			restartedAt,
			message: rolling ? `${updated}/${desired} nodes updated` : `${ready}/${desired} nodes ready`
		};
	}

	const status = workload.status as
		| {
				replicas?: number;
				updatedReplicas?: number;
				readyReplicas?: number;
				availableReplicas?: number;
				currentReplicas?: number;
		  }
		| undefined;

	// oxlint-disable-next-line typescript/no-unnecessary-type-assertion -- load-bearing: V1DaemonSetSpec has no `replicas`
	const desired = (workload as V1Deployment | V1StatefulSet).spec?.replicas ?? 1;
	const updated = status?.updatedReplicas ?? status?.currentReplicas ?? 0;
	const ready = status?.readyReplicas ?? 0;
	const available = status?.availableReplicas ?? ready;
	const surplus = (status?.replicas ?? 0) > updated;
	const rolling = observed < generation || updated < desired || available < desired || surplus;

	return {
		kind,
		name,
		desired,
		updated,
		ready,
		available,
		rolling,
		restartedAt,
		message: rolling
			? `${updated}/${desired} updated, ${ready} ready`
			: desired === 0
				? 'scaled to zero'
				: `${ready}/${desired} ready`
	};
}

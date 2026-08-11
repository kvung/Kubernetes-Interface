import type { V1Container, V1PodSpec, V1Probe } from '@kubernetes/client-node';
import type { ContainerSpec } from '$lib/types';

function describeProbe(kind: string, probe: V1Probe | undefined): string | null {
	if (!probe) return null;

	const target = probe.httpGet
		? `HTTP ${probe.httpGet.path ?? '/'}:${probe.httpGet.port}`
		: probe.tcpSocket
			? `TCP :${probe.tcpSocket.port}`
			: probe.exec
				? `exec ${(probe.exec.command ?? []).join(' ')}`
				: probe.grpc
					? `gRPC :${probe.grpc.port}`
					: 'unknown';

	const timings = [
		probe.initialDelaySeconds ? `delay ${probe.initialDelaySeconds}s` : null,
		probe.periodSeconds ? `every ${probe.periodSeconds}s` : null
	]
		.filter(Boolean)
		.join(', ');

	return `${kind}: ${target}${timings ? ` (${timings})` : ''}`;
}

export function describeContainer(container: V1Container, isInit: boolean): ContainerSpec {
	return {
		name: container.name,
		image: container.image ?? '(unknown)',
		isInit,
		imagePullPolicy: container.imagePullPolicy ?? 'IfNotPresent',
		ports: (container.ports ?? []).map((p) =>
			[p.name, `${p.containerPort}/${p.protocol ?? 'TCP'}`].filter(Boolean).join(' ')
		),
		command: container.command ?? [],
		args: container.args ?? [],
		requests: { ...container.resources?.requests },
		limits: { ...container.resources?.limits },
		envCount: (container.env ?? []).length,
		envFrom: (container.envFrom ?? [])
			.map((e) => e.secretRef?.name ?? e.configMapRef?.name ?? '')
			.filter(Boolean),
		mounts: (container.volumeMounts ?? []).map((m) => ({
			name: m.name,
			path: m.mountPath,
			readOnly: m.readOnly === true
		})),
		probes: [
			describeProbe('startup', container.startupProbe),
			describeProbe('liveness', container.livenessProbe),
			describeProbe('readiness', container.readinessProbe)
		].filter((p): p is string => p !== null)
	};
}

export function describeContainers(spec: V1PodSpec | undefined): ContainerSpec[] {
	return [
		...(spec?.initContainers ?? []).map((c) => describeContainer(c, true)),
		...(spec?.containers ?? []).map((c) => describeContainer(c, false))
	];
}

/** Distinct images across a pod template's containers - sidecars often share one image. */
export function containerImages(containers: Array<{ image?: string }> | undefined): string[] {
	return [...new Set((containers ?? []).map((c) => c.image ?? '').filter(Boolean))];
}

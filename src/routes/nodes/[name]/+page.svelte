<script lang="ts">
	import { page } from '$app/state';
	import {
		Badge,
		Button,
		Card,
		DataTable,
		Donut,
		EmptyState,
		Meter,
		RefreshAlert
	} from '$components';
	import type { TableColumn } from '$components';
	import { RefreshCw } from '$icons';
	import { getNode, listPods } from '$remote';
	import {
		createRefresher,
		describePodStatus,
		formatAge,
		formatCpu,
		formatMemory,
		startQueries
	} from '$utils';
	import type { NodeCondition, PodInfo, StatusTone } from '$lib/types';

	const name = $derived(page.params.name!);

	const queries = $derived(startQueries({ node: getNode(name), pods: listPods() }));

	const nodeQuery = $derived(queries.node);
	const podsQuery = $derived(queries.pods);
	const data = $derived({ node: await nodeQuery, pods: await podsQuery });

	const node = $derived(data.node);
	const pods = $derived(data.pods.filter((p) => p.node === name));

	const refresher = createRefresher(() => [nodeQuery, podsQuery]);

	const BADGE_TONE: Record<StatusTone, 'green' | 'amber' | 'red' | 'neutral'> = {
		ok: 'green',
		warn: 'amber',
		error: 'red',
		neutral: 'neutral'
	};

	const metrics = $derived(node.cpu.used !== null);
	const cpuValue = $derived(node.cpu.used ?? node.cpu.requested);
	const memValue = $derived(node.memory.used ?? node.memory.requested);

	const labelPairs = $derived(Object.entries(node.labels).sort(([a], [b]) => a.localeCompare(b)));
	const annotationPairs = $derived(
		Object.entries(node.annotations).sort(([a], [b]) => a.localeCompare(b))
	);

	const overview = $derived([
		{ label: 'Name', value: node.name },
		{ label: 'Hostname', value: node.hostname ?? '-' },
		{ label: 'Roles', value: node.roles.join(', ') },
		{ label: 'Status', value: node.status },
		{ label: 'Schedulable', value: node.schedulable ? 'yes' : 'no' },
		{ label: 'Internal IP', value: node.internalIP ?? '-' },
		{ label: 'External IP', value: node.externalIP ?? '-' },
		{ label: 'Created', value: node.createdAt?.toLocaleString() ?? '-' }
	]);

	const allocation = $derived([
		{
			resource: 'CPU',
			requested: formatCpu(node.cpu.requested),
			limit: node.cpu.limit > 0 ? formatCpu(node.cpu.limit) : '-',
			allocatable: formatCpu(node.cpu.allocatable),
			capacity: formatCpu(node.cpu.capacity),
			used: node.cpu.requested,
			max: node.cpu.allocatable
		},
		{
			resource: 'Memory',
			requested: formatMemory(node.memory.requested),
			limit: node.memory.limit > 0 ? formatMemory(node.memory.limit) : '-',
			allocatable: formatMemory(node.memory.allocatable),
			capacity: formatMemory(node.memory.capacity),
			used: node.memory.requested,
			max: node.memory.allocatable
		},
		{
			resource: 'Ephemeral storage',
			requested: formatMemory(node.storage.requested),
			limit: node.storage.limit > 0 ? formatMemory(node.storage.limit) : '-',
			allocatable: formatMemory(node.storage.allocatable),
			capacity: formatMemory(node.storage.capacity),
			used: node.storage.used ?? node.storage.requested,
			max: node.storage.allocatable
		},
		{
			resource: 'Pods',
			requested: String(node.pods.used),
			limit: '-',
			allocatable: String(node.pods.allocatable),
			capacity: String(node.pods.allocatable),
			used: node.pods.used,
			max: node.pods.allocatable
		}
	]);

	const system = $derived([
		{ label: 'Kubelet version', value: node.system.kubeletVersion },
		{ label: 'Kube-proxy version', value: node.system.kubeProxyVersion },
		{ label: 'Container runtime', value: node.system.containerRuntime },
		{ label: 'OS image', value: node.system.osImage },
		{ label: 'Operating system', value: node.system.operatingSystem },
		{ label: 'Architecture', value: node.system.architecture },
		{ label: 'Kernel version', value: node.system.kernelVersion },
		{ label: 'Machine ID', value: node.system.machineID },
		{ label: 'System UUID', value: node.system.systemUUID },
		{ label: 'Boot ID', value: node.system.bootID }
	]);

	type Allocation = (typeof allocation)[number];

	const allocationColumns: TableColumn<Allocation>[] = [
		{ key: 'resource', label: 'Resource' },
		{ key: 'requested', label: 'Requested' },
		{ key: 'limit', label: 'Limit' },
		{ key: 'allocatable', label: 'Allocatable' },
		{ key: 'capacity', label: 'Capacity' },
		{ key: 'usage', label: 'Requested %' }
	];

	const conditionColumns: TableColumn<NodeCondition>[] = [
		{ key: 'type', label: 'Type', sortValue: (c) => c.type },
		{ key: 'status', label: 'Status', sortValue: (c) => c.status },
		{ key: 'reason', label: 'Reason', sortValue: (c) => c.reason },
		{ key: 'message', label: 'Message' },
		{ key: 'last', label: 'Last transition', sortValue: (c) => c.lastTransitionAt, align: 'right' }
	];

	const podColumns: TableColumn<PodInfo>[] = [
		{ key: 'name', label: 'Name', sortValue: (p) => p.name },
		{ key: 'status', label: 'Status', sortValue: (p) => p.status },
		{ key: 'ready', label: 'Ready', sortValue: (p) => p.totalContainers - p.readyCount },
		{ key: 'restarts', label: 'Restarts', sortValue: (p) => p.restarts },
		{ key: 'ip', label: 'IP', sortValue: (p) => p.podIP },
		{ key: 'age', label: 'Age', sortValue: (p) => p.createdAt, align: 'right' }
	];
</script>

<div class="mb-5 flex flex-wrap items-start justify-between gap-3">
	<div class="min-w-0">
		<div class="flex flex-wrap items-center gap-2">
			<h1 class="font-mono text-xl font-semibold">{node.name}</h1>
			<Badge tone={BADGE_TONE[node.tone]}>{node.status}</Badge>
		</div>
		<p class="mt-1 text-xs text-ink-subtle">
			{node.roles.join(', ')} · {node.version} · created {formatAge(node.createdAt)} ago
		</p>
	</div>

	<Button size="sm" onclick={refresher.refresh} title="Refresh" aria-label="Refresh node">
		<RefreshCw size={16} aria-hidden="true" />
	</Button>
</div>

<RefreshAlert failure={refresher.failure} />

<div class="space-y-6">
	<div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
		<Card>
			<div class="px-4 py-3">
				<div class="text-xs text-ink-subtle">Uptime</div>
				<div class="mt-1 text-2xl font-semibold tabular-nums">
					{node.readySince ? formatAge(node.readySince) : '-'}
				</div>
				<div class="mt-0.5 text-xs text-ink-subtle">
					{node.readySince ? 'ready since ' + node.readySince.toLocaleDateString() : 'not ready'}
				</div>
			</div>
		</Card>

		<Card>
			<div class="px-4 py-3">
				<div class="text-xs text-ink-subtle">CPU</div>
				<div class="mt-1 text-2xl font-semibold tabular-nums">
					{formatCpu(node.cpu.capacity)}
				</div>
				<div class="mt-0.5 text-xs text-ink-subtle">
					{metrics ? formatCpu(cpuValue) + ' in use' : formatCpu(node.cpu.requested) + ' requested'}
				</div>
			</div>
		</Card>

		<Card>
			<div class="px-4 py-3">
				<div class="text-xs text-ink-subtle">Memory</div>
				<div class="mt-1 text-2xl font-semibold tabular-nums">
					{formatMemory(node.memory.capacity)}
				</div>
				<div class="mt-0.5 text-xs text-ink-subtle">
					{metrics
						? formatMemory(memValue) + ' in use'
						: formatMemory(node.memory.requested) + ' requested'}
				</div>
			</div>
		</Card>

		<Card>
			<div class="px-4 py-3">
				<Donut
					value={node.pods.used}
					max={node.pods.allocatable}
					label="Pods"
					caption="{node.pods.used} of {node.pods.allocatable}"
					size={72}
				/>
			</div>
		</Card>

		<Card>
			<div class="px-4 py-3">
				<Donut
					value={node.storage.used ?? node.storage.requested}
					max={node.storage.allocatable}
					label="Storage"
					caption="{formatMemory(node.storage.used ?? node.storage.requested)} {node.storage
						.used === null
						? 'req'
						: 'used'} of {formatMemory(node.storage.allocatable)}"
					size={72}
				/>
			</div>
		</Card>
	</div>

	<section>
		<h2 class="mb-3 text-sm font-semibold">Overview</h2>

		<Card>
			<dl class="divide-y divide-line">
				{#each overview as item (item.label)}
					<div class="grid gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[14rem_1fr]">
						<dt class="text-sm text-ink-subtle">{item.label}</dt>
						<dd class="min-w-0 font-mono text-sm break-all">{item.value}</dd>
					</div>
				{/each}

				<div class="grid gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[14rem_1fr]">
					<dt class="text-sm text-ink-subtle">Labels</dt>
					<dd class="min-w-0">
						{#if labelPairs.length === 0}
							<span class="font-mono text-sm text-ink-subtle">-</span>
						{:else}
							<div class="flex flex-wrap gap-1">
								{#each labelPairs as [key, value] (key)}
									<span
										class="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-badge break-all text-ink-muted"
									>
										{key}: {value}
									</span>
								{/each}
							</div>
						{/if}
					</dd>
				</div>

				<div class="grid gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[14rem_1fr]">
					<dt class="text-sm text-ink-subtle">Annotations</dt>
					<dd class="min-w-0">
						{#if annotationPairs.length === 0}
							<span class="font-mono text-sm text-ink-subtle">-</span>
						{:else}
							<div class="flex flex-wrap gap-1">
								{#each annotationPairs as [key, value] (key)}
									<span
										class="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-badge break-all text-ink-muted"
										title="{key}: {value}"
									>
										{key}: {value}
									</span>
								{/each}
							</div>
						{/if}
					</dd>
				</div>

				<div class="grid gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[14rem_1fr]">
					<dt class="text-sm text-ink-subtle">Taints</dt>
					<dd class="min-w-0">
						{#if node.taints.length === 0}
							<span class="font-mono text-sm text-ink-subtle">-</span>
						{:else}
							<div class="flex flex-wrap gap-1">
								{#each node.taints as taint (taint.id)}
									<span
										class="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-badge text-ink-muted"
									>
										{taint.key}{taint.value ? '=' + taint.value : ''}:{taint.effect}
									</span>
								{/each}
							</div>
						{/if}
					</dd>
				</div>
			</dl>
		</Card>
	</section>

	<section>
		<h2 class="mb-3 text-sm font-semibold">Resource allocation</h2>

		<DataTable
			columns={allocationColumns}
			rows={allocation}
			rowKey={(a) => a.resource}
			noun="resources"
			pageSize={0}
		>
			{#snippet row(item)}
				<td class="px-4 py-2 text-sm font-medium">{item.resource}</td>
				<td class="px-4 py-2 font-mono text-xs">{item.requested}</td>
				<td class="px-4 py-2 font-mono text-xs">{item.limit}</td>
				<td class="px-4 py-2 font-mono text-xs">{item.allocatable}</td>
				<td class="px-4 py-2 font-mono text-xs">{item.capacity}</td>
				<td class="px-4 py-2">
					<Meter value={item.used} max={item.max} />
				</td>
			{/snippet}
		</DataTable>
	</section>

	<section>
		<h2 class="mb-3 text-sm font-semibold">System info</h2>

		<Card>
			<dl class="divide-y divide-line">
				{#each system as item (item.label)}
					<div class="grid gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[14rem_1fr]">
						<dt class="text-sm text-ink-subtle">{item.label}</dt>
						<dd class="min-w-0 font-mono text-sm break-all">{item.value}</dd>
					</div>
				{/each}
			</dl>
		</Card>
	</section>

	<section>
		<h2 class="mb-3 text-sm font-semibold">
			Conditions <span class="font-normal text-ink-subtle">({node.conditions.length})</span>
		</h2>

		<DataTable
			columns={conditionColumns}
			rows={node.conditions}
			rowKey={(c) => c.type}
			noun="conditions"
			pageSize={0}
		>
			{#snippet row(condition)}
				<td class="px-4 py-2 text-sm font-medium">{condition.type}</td>
				<td class="px-4 py-2">
					<Badge tone={condition.healthy ? 'green' : 'red'}>{condition.status}</Badge>
				</td>
				<td class="px-4 py-2 text-xs">{condition.reason ?? '-'}</td>
				<td class="px-4 py-2 text-xs text-ink-muted">{condition.message ?? '-'}</td>
				<td
					class="px-4 py-2 text-right text-ink-muted tabular-nums"
					title={condition.lastTransitionAt?.toLocaleString() ?? ''}
				>
					{formatAge(condition.lastTransitionAt)}
				</td>
			{/snippet}
		</DataTable>
	</section>

	<section>
		<h2 class="mb-3 text-sm font-semibold">
			Pods <span class="font-normal text-ink-subtle">({pods.length})</span>
		</h2>

		<DataTable
			columns={podColumns}
			rows={pods}
			rowKey={(p) => `${p.namespace}/${p.name}`}
			noun="pods"
			search={(p) => `${p.name} ${p.namespace} ${p.status} ${p.podIP ?? ''}`}
			defaultSort={{ key: 'name' }}
			pageSize={10}
		>
			{#snippet row(pod)}
				<td class="px-4 py-2">
					<a
						href="/pods/{pod.namespace}/{pod.name}"
						class="font-mono font-medium hover:text-accent"
					>
						{pod.name}
					</a>
					<div class="mt-0.5 font-mono text-xs text-ink-subtle">{pod.namespace}</div>
				</td>
				<td class="px-4 py-2">
					<Badge tone={BADGE_TONE[pod.tone]} title={describePodStatus(pod.status)}
						>{pod.status}</Badge
					>
				</td>
				<td class="px-4 py-2 tabular-nums">
					<span class={pod.readyCount < pod.totalContainers ? 'font-semibold text-danger' : ''}>
						{pod.readyCount}/{pod.totalContainers}
					</span>
				</td>
				<td class="px-4 py-2 tabular-nums">
					<span class={pod.restarts > 0 ? 'text-ink' : 'text-ink-subtle'}>{pod.restarts}</span>
				</td>
				<td class="px-4 py-2 font-mono text-xs text-ink-muted">{pod.podIP ?? '-'}</td>
				<td class="px-4 py-2 text-right text-ink-muted tabular-nums">
					{formatAge(pod.createdAt)}
				</td>
			{/snippet}

			{#snippet empty()}
				<EmptyState>No pods scheduled on this node.</EmptyState>
			{/snippet}
		</DataTable>
	</section>
</div>

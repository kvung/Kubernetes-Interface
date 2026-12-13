<script lang="ts">
	import { Alert, Badge, Button, DataTable, EmptyState, Meter, RefreshAlert } from '$components';
	import type { TableColumn } from '$components';
	import { RefreshCw } from '$icons';
	import { listNodes } from '$remote';
	import { createRefresher, formatAge, formatCpu, formatMemory } from '$utils';
	import type { NodeInfo, StatusTone } from '$lib/types';

	const nodesQuery = $derived(listNodes());
	const data = $derived(await nodesQuery);
	const nodes = $derived(data.nodes);

	const refresher = createRefresher(() => [nodesQuery]);

	const BADGE_TONE: Record<StatusTone, 'green' | 'amber' | 'red' | 'neutral'> = {
		ok: 'green',
		warn: 'amber',
		error: 'red',
		neutral: 'neutral'
	};

	const cpuValue = (n: NodeInfo) => n.cpu.used ?? n.cpu.requested;
	const memValue = (n: NodeInfo) => n.memory.used ?? n.memory.requested;

	const columns = $derived<TableColumn<NodeInfo>[]>([
		{ key: 'name', label: 'Name', sortValue: (n) => n.name },
		{
			key: 'cpu',
			label: data.metricsAvailable ? 'CPU usage' : 'CPU requested',
			sortValue: (n) => (n.cpu.allocatable > 0 ? cpuValue(n) / n.cpu.allocatable : 0)
		},
		{
			key: 'memory',
			label: data.metricsAvailable ? 'Memory usage' : 'Memory requested',
			sortValue: (n) => (n.memory.allocatable > 0 ? memValue(n) / n.memory.allocatable : 0)
		},
		{ key: 'status', label: 'Status', sortValue: (n) => n.status },
		{ key: 'internal', label: 'Internal IP', sortValue: (n) => n.internalIP },
		{ key: 'external', label: 'External IP', sortValue: (n) => n.externalIP },
		{ key: 'version', label: 'Version', sortValue: (n) => n.version },
		{ key: 'age', label: 'Age', sortValue: (n) => n.createdAt, align: 'right' }
	]);
</script>

<div class="mb-5 flex flex-wrap items-baseline justify-between gap-3">
	<h1 class="text-xl font-semibold">Nodes</h1>
	<Button size="sm" onclick={refresher.refresh} title="Refresh" aria-label="Refresh nodes">
		<RefreshCw size={16} aria-hidden="true" />
	</Button>
</div>

<RefreshAlert failure={refresher.failure} />

{#if !data.metricsAvailable}
	<div class="mb-4">
		<Alert tone="amber">
			Live CPU and memory usage needs metrics-server, which is not installed on this cluster. The
			columns below show resources <strong>requested</strong> by the pods on each node instead.
		</Alert>
	</div>
{/if}

<DataTable
	{columns}
	rows={nodes}
	rowKey={(n) => n.name}
	noun="nodes"
	search={(n) => `${n.name} ${n.status} ${n.internalIP ?? ''} ${n.externalIP ?? ''} ${n.version}`}
	defaultSort={{ key: 'name' }}
>
	{#snippet row(node)}
		<td class="px-4 py-2">
			<a href="/nodes/{node.name}" class="font-mono font-medium hover:text-accent">{node.name}</a>
			{#if node.roles[0] !== '<none>'}
				<div class="mt-0.5 text-xs text-ink-subtle">{node.roles.join(', ')}</div>
			{/if}
		</td>
		<td class="px-4 py-2">
			<Meter
				value={cpuValue(node)}
				max={node.cpu.allocatable}
				label="{formatCpu(cpuValue(node))} / {formatCpu(node.cpu.allocatable)}"
			/>
		</td>
		<td class="px-4 py-2">
			<Meter
				value={memValue(node)}
				max={node.memory.allocatable}
				label="{formatMemory(memValue(node))} / {formatMemory(node.memory.allocatable)}"
			/>
		</td>
		<td class="px-4 py-2">
			<Badge tone={BADGE_TONE[node.tone]}>{node.status}</Badge>
		</td>
		<td class="px-4 py-2 font-mono text-xs text-ink-muted">{node.internalIP ?? '-'}</td>
		<td class="px-4 py-2 font-mono text-xs text-ink-muted">{node.externalIP ?? '-'}</td>
		<td class="px-4 py-2 font-mono text-xs text-ink-muted">{node.version}</td>
		<td
			class="px-4 py-2 text-right text-ink-muted tabular-nums"
			title={node.createdAt?.toLocaleString() ?? ''}
		>
			{formatAge(node.createdAt)}
		</td>
	{/snippet}

	{#snippet empty()}
		<EmptyState>No nodes in this cluster.</EmptyState>
	{/snippet}
</DataTable>

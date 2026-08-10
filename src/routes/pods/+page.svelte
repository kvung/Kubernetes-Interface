<script lang="ts">
	import { Badge, Button, DataTable, EmptyState, StatusTile } from '$components';
	import type { TableColumn } from '$components';
	import { RefreshCw } from '$icons';
	import { listPods } from '$remote';
	import { formatAge } from '$utils';
	import type { PodInfo, StatusTone } from '$lib/types';

	const pods = $derived(listPods());
	const all = $derived(await pods);

	let namespace = $state('');
	let tone = $state<StatusTone | ''>('');
	let live = $state(true);

	$effect(() => {
		if (!live) return;
		const timer = setInterval(() => pods.refresh(), 5000);
		return () => clearInterval(timer);
	});

	const namespaces = $derived([...new Set(all.map((p) => p.namespace))].sort());

	const counts = $derived({
		ok: all.filter((p) => p.tone === 'ok').length,
		warn: all.filter((p) => p.tone === 'warn').length,
		error: all.filter((p) => p.tone === 'error').length,
		neutral: all.filter((p) => p.tone === 'neutral').length
	});

	const shown = $derived(
		all
			.filter((p) => !namespace || p.namespace === namespace)
			.filter((p) => !tone || p.tone === tone)
	);

	const BADGE_TONE = {
		ok: 'green',
		warn: 'amber',
		error: 'red',
		neutral: 'neutral'
	} as const;

	function toggleTone(next: StatusTone) {
		tone = tone === next ? '' : next;
	}

	const columns: TableColumn<PodInfo>[] = [
		{ key: 'name', label: 'Name', sortValue: (p) => p.name },
		{ key: 'namespace', label: 'Namespace', sortValue: (p) => p.namespace },
		{ key: 'status', label: 'Status', sortValue: (p) => p.status },
		{ key: 'ready', label: 'Ready', sortValue: (p) => p.totalContainers - p.readyCount },
		{ key: 'restarts', label: 'Restarts', sortValue: (p) => p.restarts },
		{ key: 'age', label: 'Age', sortValue: (p) => p.createdAt },
		{ key: 'node', label: 'Node', sortValue: (p) => p.node }
	];
</script>

<div class="mb-5 flex flex-wrap items-baseline justify-between gap-3">
	<h1 class="text-xl font-semibold">Pods</h1>
	<Button size="sm" onclick={() => pods.refresh()} title="Refresh now" aria-label="Refresh pods">
		<RefreshCw size={16} aria-hidden="true" />
	</Button>
</div>

<div class="mb-4 grid grid-cols-4 gap-2">
	<StatusTile
		label="Running"
		count={counts.ok}
		tone="ok"
		selected={tone === 'ok'}
		onclick={() => toggleTone('ok')}
	/>
	<StatusTile
		label="Pending"
		count={counts.warn}
		tone="warn"
		selected={tone === 'warn'}
		onclick={() => toggleTone('warn')}
	/>
	<StatusTile
		label="Failing"
		count={counts.error}
		tone="error"
		selected={tone === 'error'}
		onclick={() => toggleTone('error')}
	/>
	<StatusTile
		label="Completed"
		count={counts.neutral}
		tone="neutral"
		selected={tone === 'neutral'}
		onclick={() => toggleTone('neutral')}
	/>
</div>

<DataTable
	{columns}
	rows={shown}
	rowKey={(p) => `${p.namespace}/${p.name}`}
	noun="pods"
	search={(p) => `${p.name} ${p.namespace} ${p.status} ${p.node ?? ''}`}
	defaultSort={{ key: 'namespace' }}
>
	{#snippet toolbar()}
		<label class="text-ink-muted flex items-center gap-2 text-sm">
			Namespace
			<select bind:value={namespace} class="field rounded-control" aria-label="Filter by namespace">
				<option value="">All ({all.length})</option>
				{#each namespaces as ns (ns)}
					<option value={ns}>{ns}</option>
				{/each}
			</select>
		</label>

		<label class="text-ink-muted flex items-center gap-2 text-sm">
			<input type="checkbox" bind:checked={live} class="accent-accent-solid" />
			Auto-refresh every 5s
		</label>
	{/snippet}

	{#snippet row(pod)}
		<td class="px-4 py-2 font-mono">{pod.name}</td>
		<td class="px-4 py-2">
			<a href="/ns/{pod.namespace}" class="hover:text-accent font-mono">{pod.namespace}</a>
		</td>
		<td class="px-4 py-2">
			<Badge tone={BADGE_TONE[pod.tone]}>{pod.status}</Badge>
		</td>
		<td class="px-4 py-2 tabular-nums">
			<span class={pod.readyCount < pod.totalContainers ? 'text-danger font-semibold' : ''}>
				{pod.readyCount}/{pod.totalContainers}
			</span>
		</td>
		<td class="px-4 py-2 tabular-nums">
			<span class={pod.restarts > 0 ? 'text-ink' : 'text-ink-subtle'}>{pod.restarts}</span>
			{#if pod.lastRestartAt}
				<span class="text-ink-subtle text-xs">({formatAge(pod.lastRestartAt)} ago)</span>
			{/if}
		</td>
		<td class="text-ink-muted px-4 py-2 tabular-nums">{formatAge(pod.createdAt)}</td>
		<td class="text-ink-subtle px-4 py-2 font-mono text-xs">{pod.node ?? '-'}</td>
	{/snippet}

	{#snippet empty()}
		<EmptyState>
			{all.length === 0 ? 'No pods in this cluster.' : 'No pod matches these filters.'}
		</EmptyState>
	{/snippet}
</DataTable>

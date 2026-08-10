<script lang="ts">
	import { Badge, Button, DataTable, EmptyState, FilterSelect, StatusTile } from '$components';
	import type { TableColumn } from '$components';
	import { RefreshCw } from '$icons';
	import { listPods } from '$remote';
	import { describePodStatus, formatAge } from '$utils';
	import type { PodInfo, StatusTone } from '$lib/types';

	const pods = $derived(listPods());
	const all = $derived(await pods);

	let namespace = $state('');
	let status = $state('');
	let live = $state(true);

	$effect(() => {
		if (!live) return;
		const timer = setInterval(() => pods.refresh(), 5000);
		return () => clearInterval(timer);
	});

	const namespaceOptions = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const p of all) counts.set(p.namespace, (counts.get(p.namespace) ?? 0) + 1);
		return [...counts.entries()]
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([name, count]) => ({ value: name, label: name, count }));
	});

	const statusOptions = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const p of all) counts.set(p.status, (counts.get(p.status) ?? 0) + 1);
		return [...counts.entries()]
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([name, count]) => ({ value: name, label: name, count }));
	});

	const counts = $derived({
		ok: all.filter((p) => p.tone === 'ok').length,
		warn: all.filter((p) => p.tone === 'warn').length,
		error: all.filter((p) => p.tone === 'error').length,
		neutral: all.filter((p) => p.tone === 'neutral').length
	});

	const shown = $derived(
		all
			.filter((p) => !namespace || p.namespace === namespace)
			.filter((p) => !status || p.status === status)
	);

	const BADGE_TONE: Record<StatusTone, 'green' | 'amber' | 'red' | 'neutral'> = {
		ok: 'green',
		warn: 'amber',
		error: 'red',
		neutral: 'neutral'
	};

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
	<StatusTile label="Running" count={counts.ok} tone="ok" />
	<StatusTile label="Pending" count={counts.warn} tone="warn" />
	<StatusTile label="Failing" count={counts.error} tone="error" />
	<StatusTile label="Completed" count={counts.neutral} tone="neutral" />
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
		<FilterSelect
			label="Namespace"
			bind:value={namespace}
			options={namespaceOptions}
			allLabel="All ({all.length})"
			searchPlaceholder="Search namespaces…"
		/>

		<FilterSelect
			label="Status"
			bind:value={status}
			options={statusOptions}
			allLabel="All"
			searchPlaceholder="Search statuses…"
			width="w-52"
		/>
	{/snippet}

	{#snippet actions()}
		<label class="text-ink-muted flex items-center gap-2 text-sm">
			<input type="checkbox" bind:checked={live} class="accent-accent-solid" />
			Auto-refresh every 5s
		</label>
	{/snippet}

	{#snippet row(pod)}
		<td class="px-4 py-2">
			<a
				href="/pods/{pod.namespace}/{pod.name}"
				class="hover:text-accent font-mono font-medium">{pod.name}</a
			>
		</td>
		<td class="px-4 py-2">
			<a href="/ns/{pod.namespace}" class="hover:text-accent font-mono">{pod.namespace}</a>
		</td>
		<td class="px-4 py-2">
			<Badge tone={BADGE_TONE[pod.tone]} title={describePodStatus(pod.status)}>{pod.status}</Badge>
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

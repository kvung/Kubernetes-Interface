<script lang="ts">
	import { Badge, Button, DataTable, EmptyState, FilterSelect, StatusTile } from '$components';
	import type { TableColumn } from '$components';
	import { RefreshCw } from '$icons';
	import { listDaemonSets } from '$remote';
	import { formatAge } from '$utils';
	import type { DaemonSetInfo, StatusTone } from '$lib/types';

	const query = $derived(listDaemonSets());
	const all = $derived(await query);

	let namespace = $state('');
	let live = $state(false);

	$effect(() => {
		if (!live) return;
		const timer = setInterval(() => query.refresh(), 5000);
		return () => clearInterval(timer);
	});

	const namespaceOptions = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const s of all) counts.set(s.namespace, (counts.get(s.namespace) ?? 0) + 1);
		return [...counts.entries()]
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([name, count]) => ({ value: name, label: name, count }));
	});

	const counts = $derived({
		ok: all.filter((s) => s.tone === 'ok').length,
		warn: all.filter((s) => s.tone === 'warn').length,
		error: all.filter((s) => s.tone === 'error').length,
		neutral: all.filter((s) => s.tone === 'neutral').length
	});

	const shown = $derived(all.filter((s) => !namespace || s.namespace === namespace));

	const BADGE_TONE: Record<StatusTone, 'green' | 'amber' | 'red' | 'neutral'> = {
		ok: 'green',
		warn: 'amber',
		error: 'red',
		neutral: 'neutral'
	};

	const columns: TableColumn<DaemonSetInfo>[] = [
		{ key: 'name', label: 'Name', sortValue: (s) => s.name },
		{ key: 'namespace', label: 'Namespace', sortValue: (s) => s.namespace },
		{ key: 'image', label: 'Image', sortValue: (s) => s.images.join(' ') },
		{ key: 'status', label: 'Status', sortValue: (s) => s.status },
		{
			key: 'ready',
			label: 'Ready',
			title:
				'Pods ready, out of the nodes this daemon set should run on. Desired follows the node count and any node selector, not a replica setting.',
			sortValue: (s) => s.desired - s.ready
		},
		{
			key: 'updated',
			label: 'Up-to-date',
			title: 'Nodes already running the current pod template.',
			sortValue: (s) => s.updated
		},
		{ key: 'age', label: 'Age', sortValue: (s) => s.createdAt, align: 'right' }
	];
</script>

<div class="mb-5 flex flex-wrap items-baseline justify-between gap-3">
	<h1 class="text-xl font-semibold">Daemon Sets</h1>
	<Button size="sm" onclick={() => query.refresh()} title="Refresh" aria-label="Refresh">
		<RefreshCw size={16} aria-hidden="true" />
	</Button>
</div>

<div class="mb-4 grid grid-cols-4 gap-2">
	<StatusTile label="Ready" count={counts.ok} tone="ok" />
	<StatusTile label="Rolling out" count={counts.warn} tone="warn" />
	<StatusTile label="Unavailable" count={counts.error} tone="error" />
	<StatusTile label="Not scheduled" count={counts.neutral} tone="neutral" />
</div>

<DataTable
	{columns}
	rows={shown}
	rowKey={(s) => `${s.namespace}/${s.name}`}
	noun="daemon sets"
	search={(s) => `${s.name} ${s.namespace} ${s.status} ${s.images.join(' ')}`}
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
	{/snippet}

	{#snippet actions()}
		<label class="text-ink-muted flex items-center gap-2 text-sm">
			<input type="checkbox" bind:checked={live} class="accent-accent-solid" />
			Auto-refresh every 5s
		</label>
	{/snippet}

	{#snippet row(set)}
		<td class="px-4 py-2">
			<a
				href="/daemonsets/{set.namespace}/{set.name}"
				class="hover:text-accent font-mono text-sm font-medium"
			>
				{set.name}
			</a>
		</td>
		<td class="px-4 py-2">
			<a href="/ns/{set.namespace}" class="hover:text-accent font-mono text-sm">{set.namespace}</a>
		</td>
		<td class="px-4 py-2">
			{#if set.images.length === 0}
				<span class="text-ink-subtle text-xs">-</span>
			{:else}
				<div class="max-w-[22rem] space-y-0.5">
					{#each set.images as image (image)}
						<div class="text-ink-muted truncate font-mono text-xs" title={image}>{image}</div>
					{/each}
				</div>
			{/if}
		</td>
		<td class="px-4 py-2">
			<Badge tone={BADGE_TONE[set.tone]}>{set.status}</Badge>
		</td>
		<td class="px-4 py-2 tabular-nums">
			<span class={set.ready < set.desired ? 'text-danger font-semibold' : ''}>
				{set.ready}/{set.desired}
			</span>
			<span class="text-ink-subtle text-xs">nodes</span>
		</td>
		<td class="text-ink-muted px-4 py-2 tabular-nums">{set.updated}</td>
		<td
			class="text-ink-muted px-4 py-2 text-right tabular-nums"
			title={set.createdAt?.toLocaleString() ?? ''}
		>
			{formatAge(set.createdAt)}
		</td>
	{/snippet}

	{#snippet empty()}
		<EmptyState>No daemon sets in this cluster.</EmptyState>
	{/snippet}
</DataTable>

<script lang="ts">
	import { Badge, Button, DataTable, EmptyState, FilterSelect, StatusTile } from '$components';
	import type { TableColumn } from '$components';
	import { RefreshCw } from '$icons';
	import { listDeployments } from '$remote';
	import { describeDeploymentStatus, formatAge } from '$utils';
	import type { DeploymentInfo, StatusTone } from '$lib/types';

	const query = $derived(listDeployments());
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
		for (const d of all) counts.set(d.namespace, (counts.get(d.namespace) ?? 0) + 1);
		return [...counts.entries()]
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([name, count]) => ({ value: name, label: name, count }));
	});

	const counts = $derived({
		ok: all.filter((d) => d.tone === 'ok').length,
		warn: all.filter((d) => d.tone === 'warn').length,
		error: all.filter((d) => d.tone === 'error').length,
		neutral: all.filter((d) => d.tone === 'neutral').length
	});

	const shown = $derived(all.filter((d) => !namespace || d.namespace === namespace));

	const BADGE_TONE: Record<StatusTone, 'green' | 'amber' | 'red' | 'neutral'> = {
		ok: 'green',
		warn: 'amber',
		error: 'red',
		neutral: 'neutral'
	};

	const columns: TableColumn<DeploymentInfo>[] = [
		{ key: 'name', label: 'Name', sortValue: (d) => d.name },
		{ key: 'namespace', label: 'Namespace', sortValue: (d) => d.namespace },
		{
			key: 'image',
			label: 'Image',
			title: 'Container images in the current pod template.',
			sortValue: (d) => d.images.join(' ')
		},
		{
			key: 'status',
			label: 'Status',
			title: 'Hover a status for what it means.',
			sortValue: (d) => d.status
		},
		{
			key: 'ready',
			label: 'Ready',
			title: 'Replicas passing their readiness probe, out of the number requested.',
			sortValue: (d) => d.desired - d.ready
		},
		{
			key: 'updated',
			label: 'Up-to-date',
			title:
				'Replicas already running the current pod template. Below the desired count means a rollout is still in progress.',
			sortValue: (d) => d.updated
		},
		{
			key: 'available',
			label: 'Available',
			title:
				'Replicas that have stayed ready long enough to serve traffic (minReadySeconds). These are the ones actually taking requests.',
			sortValue: (d) => d.available
		},
		{
			key: 'rollout',
			label: 'Last rollout',
			title: 'When the deployment last changed its pod template.',
			sortValue: (d) => d.lastRolloutAt,
			align: 'right'
		}
	];
</script>

<div class="mb-5 flex flex-wrap items-baseline justify-between gap-3">
	<h1 class="text-xl font-semibold">Deployments</h1>
	<Button
		size="sm"
		onclick={() => query.refresh()}
		title="Refresh"
		aria-label="Refresh deployments"
	>
		<RefreshCw size={16} aria-hidden="true" />
	</Button>
</div>

<div class="mb-4 grid grid-cols-4 gap-2">
	<StatusTile label="Available" count={counts.ok} tone="ok" />
	<StatusTile label="Progressing" count={counts.warn} tone="warn" />
	<StatusTile label="Failing" count={counts.error} tone="error" />
	<StatusTile label="Scaled to zero" count={counts.neutral} tone="neutral" />
</div>

<DataTable
	{columns}
	rows={shown}
	rowKey={(d) => `${d.namespace}/${d.name}`}
	noun="deployments"
	search={(d) => `${d.name} ${d.namespace} ${d.status} ${d.images.join(' ')}`}
	defaultSort={{ key: 'rollout', direction: 'desc' }}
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

	{#snippet row(deployment)}
		<td class="px-4 py-2">
			<a
				href="/deployments/{deployment.namespace}/{deployment.name}"
				class="hover:text-accent font-mono text-sm font-medium"
			>
				{deployment.name}
			</a>
		</td>
		<td class="px-4 py-2">
			<a href="/ns/{deployment.namespace}" class="hover:text-accent font-mono text-sm">
				{deployment.namespace}
			</a>
		</td>
		<td class="px-4 py-2">
			{#if deployment.images.length === 0}
				<span class="text-ink-subtle text-xs">-</span>
			{:else}
				<div class="max-w-[22rem] space-y-0.5">
					{#each deployment.images as image (image)}
						<div class="text-ink-muted truncate font-mono text-xs" title={image}>{image}</div>
					{/each}
				</div>
			{/if}
		</td>
		{@const described = describeDeploymentStatus(deployment.status)}
		<td class="px-4 py-2">
			<Badge tone={BADGE_TONE[deployment.tone]} title={described.hint}>{described.label}</Badge>
		</td>
		<td class="px-4 py-2 tabular-nums">
			<span class={deployment.ready < deployment.desired ? 'text-danger font-semibold' : ''}>
				{deployment.ready}/{deployment.desired}
			</span>
		</td>
		<td class="text-ink-muted px-4 py-2 tabular-nums">{deployment.updated}</td>
		<td class="text-ink-muted px-4 py-2 tabular-nums">{deployment.available}</td>
		<td
			class="text-ink-muted px-4 py-2 text-right tabular-nums"
			title={deployment.lastRolloutAt?.toLocaleString() ?? ''}
		>
			{formatAge(deployment.lastRolloutAt)}
		</td>
	{/snippet}

	{#snippet empty()}
		<EmptyState>No deployments in this cluster.</EmptyState>
	{/snippet}
</DataTable>

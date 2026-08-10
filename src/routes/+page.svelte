<script lang="ts">
	import {
		Badge,
		Button,
		DataTable,
		EmptyState,
		FilterSelect,
		StatCard
	} from '$components';
	import type { TableColumn } from '$components';
	import { Box, Boxes, Cpu, Database, Layers, RefreshCw, Server, TriangleAlert } from '$icons';
	import { clusterOverview, listClusterEvents } from '$remote';
	import { formatAge, startQueries } from '$utils';
	import type { ClusterEvent } from '$lib/types';

	const queries = $derived(
		startQueries({
			overview: clusterOverview(),
			events: listClusterEvents()
		})
	);

	const overviewQuery = $derived(queries.overview);
	const eventsQuery = $derived(queries.events);

	const data = $derived({
		overview: await overviewQuery,
		events: await eventsQuery
	});

	const overview = $derived(data.overview);
	const events = $derived(data.events);

	let live = $state(false);

	$effect(() => {
		if (!live) return;
		const timer = setInterval(refreshAll, 5000);
		return () => clearInterval(timer);
	});

	function refreshAll() {
		overviewQuery.refresh();
		eventsQuery.refresh();
	}

	let type = $state('Warning');
	let namespace = $state('');

	const typeOptions = $derived([
		{
			value: 'Warning',
			label: 'Warnings',
			count: events.filter((e) => e.type === 'Warning').length
		},
		{
			value: 'Normal',
			label: 'Normal',
			count: events.filter((e) => e.type !== 'Warning').length
		}
	]);

	const matchesType = (e: ClusterEvent) =>
		!type || (type === 'Warning' ? e.type === 'Warning' : e.type !== 'Warning');

	const namespaceOptions = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const e of events.filter(matchesType)) {
			if (!e.namespace) continue;
			counts.set(e.namespace, (counts.get(e.namespace) ?? 0) + 1);
		}
		return [...counts.entries()]
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([name, count]) => ({ value: name, label: name, count }));
	});

	const shown = $derived(
		events.filter((e) => matchesType(e) && (!namespace || e.namespace === namespace))
	);

	const podsDetail = $derived.by(() => {
		const parts: string[] = [];
		if (overview.pods.failing > 0) parts.push(`${overview.pods.failing} failing`);
		if (overview.pods.notReady > 0) parts.push(`${overview.pods.notReady} not ready`);
		return parts.length > 0 ? parts.join(', ') : 'All ready';
	});

	function health(healthy: number, total: number) {
		if (total === 0) return 'neutral' as const;
		return healthy === total ? ('ok' as const) : ('error' as const);
	}

	const columns: TableColumn<ClusterEvent>[] = [
		{ key: 'type', label: 'Type', sortValue: (e) => e.type },
		{ key: 'reason', label: 'Reason', sortValue: (e) => e.reason },
		{ key: 'namespace', label: 'Namespace', sortValue: (e) => e.namespace },
		{ key: 'object', label: 'Object', sortValue: (e) => e.objectName },
		{ key: 'message', label: 'Message', sortValue: (e) => e.message },
		{ key: 'count', label: 'Count', sortValue: (e) => e.count, align: 'right' },
		{ key: 'last', label: 'Last seen', sortValue: (e) => e.lastAt, align: 'right' }
	];
</script>

<div class="mb-5 flex flex-wrap items-baseline justify-between gap-3">
	<h1 class="text-xl font-semibold">Dashboard</h1>
	<Button size="sm" onclick={refreshAll} title="Refresh" aria-label="Refresh">
		<RefreshCw size={16} aria-hidden="true" />
	</Button>
</div>

<div class="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-7">
	<StatCard
		label="Nodes"
		value="{overview.nodes.healthy}/{overview.nodes.total}"
		detail={overview.nodes.healthy === overview.nodes.total
			? 'All ready'
			: `${overview.nodes.total - overview.nodes.healthy} not ready`}
		tone={health(overview.nodes.healthy, overview.nodes.total)}
		href="/nodes"
		icon={Server}
	/>

	<StatCard
		label="Namespaces"
		value={String(overview.namespaces)}
		detail="Active"
		href="/namespaces"
		icon={Boxes}
	/>

	<StatCard
		label="Pods"
		value="{overview.pods.ready}/{overview.pods.total}"
		detail={podsDetail}
		tone={overview.pods.failing > 0 ? 'error' : overview.pods.notReady > 0 ? 'warn' : 'ok'}
		href="/pods"
		icon={Box}
	/>

	<StatCard
		label="Deployments"
		value="{overview.deployments.healthy}/{overview.deployments.total}"
		detail="Available"
		tone={health(overview.deployments.healthy, overview.deployments.total)}
		href="/deployments"
		icon={Layers}
	/>

	<StatCard
		label="Stateful Sets"
		value="{overview.statefulSets.healthy}/{overview.statefulSets.total}"
		detail="Ready"
		tone={health(overview.statefulSets.healthy, overview.statefulSets.total)}
		href="/statefulsets"
		icon={Database}
	/>

	<StatCard
		label="Daemon Sets"
		value="{overview.daemonSets.healthy}/{overview.daemonSets.total}"
		detail="Ready on all nodes"
		tone={health(overview.daemonSets.healthy, overview.daemonSets.total)}
		href="/daemonsets"
		icon={Cpu}
	/>

	<StatCard
		label="Warnings"
		value={String(overview.warnings)}
		detail="Recent events"
		tone={overview.warnings > 0 ? 'warn' : 'ok'}
		icon={TriangleAlert}
	/>
</div>

<section>
	<h2 class="mb-3 text-base font-semibold">Events</h2>

	<DataTable
		{columns}
		rows={shown}
		rowKey={(e) => e.id}
		noun="events"
		search={(e) => `${e.type} ${e.reason} ${e.message} ${e.namespace} ${e.objectName} ${e.source}`}
		defaultSort={{ key: 'last', direction: 'desc' }}
		pageSize={15}
	>
		{#snippet toolbar()}
			<FilterSelect
				label="Type"
				bind:value={type}
				options={typeOptions}
				allLabel="All events ({events.length})"
				searchPlaceholder="Search types…"
			/>

			<FilterSelect
				label="Namespace"
				bind:value={namespace}
				options={namespaceOptions}
				allLabel="All ({events.filter(matchesType).length})"
				searchPlaceholder="Search namespaces…"
			/>
		{/snippet}

		{#snippet actions()}
			<label class="text-ink-muted flex items-center gap-2 text-sm">
				<input type="checkbox" bind:checked={live} class="accent-accent-solid" />
				Auto-refresh every 5s
			</label>
		{/snippet}

		{#snippet row(event)}
			<td class="px-4 py-2">
				<Badge tone={event.type === 'Warning' ? 'red' : 'neutral'}>{event.type}</Badge>
			</td>
			<td class="px-4 py-2 font-medium">{event.reason}</td>
			<td class="px-4 py-2">
				{#if event.namespace}
					<a href="/ns/{event.namespace}" class="hover:text-accent font-mono text-sm">
						{event.namespace}
					</a>
				{:else}
					<span class="text-ink-subtle text-xs">-</span>
				{/if}
			</td>
			<td class="px-4 py-2">
				<div class="max-w-[16rem]">
					{#if event.href}
						<a href={event.href} class="hover:text-accent block truncate font-mono text-sm">
							{event.objectName}
						</a>
					{:else}
						<span class="block truncate font-mono text-sm">{event.objectName}</span>
					{/if}
					<div class="text-ink-subtle text-xs">{event.objectKind}</div>
				</div>
			</td>
			<td class="text-ink-muted px-4 py-2 text-xs">
				<div class="max-w-[38rem]">{event.message}</div>
			</td>
			<td class="text-ink-muted px-4 py-2 text-right tabular-nums">{event.count}</td>
			<td
				class="text-ink-muted px-4 py-2 text-right tabular-nums"
				title={event.lastAt?.toLocaleString() ?? ''}
			>
				{formatAge(event.lastAt)}
			</td>
		{/snippet}

		{#snippet empty()}
			<EmptyState>
				{#if type === 'Warning'}
					No warning events in the cluster.
				{:else}
					No events match this filter.
				{/if}
			</EmptyState>
		{/snippet}
	</DataTable>
</section>

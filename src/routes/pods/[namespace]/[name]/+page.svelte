<script lang="ts">
	import { page } from '$app/state';
	import { Badge, Button, Card, DataTable, EmptyState } from '$components';
	import type { TableColumn } from '$components';
	import { RefreshCw } from '$icons';
	import { getPod, listPodEvents } from '$remote';
	import { describePodStatus, formatAge, startQueries } from '$utils';
	import type { ContainerInfo, ResourceEvent, StatusTone, TolerationInfo } from '$lib/types';

	const namespace = $derived(page.params.namespace!);
	const name = $derived(page.params.name!);

	const queries = $derived(
		startQueries({
			pod: getPod({ namespace, name }),
			events: listPodEvents({ namespace, name })
		})
	);

	const podQuery = $derived(queries.pod);
	const eventsQuery = $derived(queries.events);
	const data = $derived({ pod: await podQuery, events: await eventsQuery });

	const pod = $derived(data.pod);
	const events = $derived(data.events);

	let live = $state(true);

	$effect(() => {
		if (!live) return;
		const timer = setInterval(() => {
			podQuery.refresh();
			eventsQuery.refresh();
		}, 5000);
		return () => clearInterval(timer);
	});

	const BADGE_TONE: Record<StatusTone, 'green' | 'amber' | 'red' | 'neutral'> = {
		ok: 'green',
		warn: 'amber',
		error: 'red',
		neutral: 'neutral'
	};

	const overview = $derived([
		{ label: 'Namespace', value: pod.namespace, href: `/ns/${pod.namespace}` },
		{
			label: 'Node',
			value: pod.node ?? '-',
			href: pod.node ? `/nodes/${pod.node}` : undefined
		},
		{ label: 'Pod IP', value: pod.podIP ?? '-' },
		{ label: 'Host IP', value: pod.hostIP ?? '-' },
		{ label: 'QoS class', value: pod.qosClass ?? '-' },
		{ label: 'Service account', value: pod.serviceAccount ?? '-' },
		{ label: 'Restart policy', value: pod.restartPolicy ?? '-' },
		{
			label: 'Controlled by',
			value: pod.owner ? `${pod.owner.kind}/${pod.owner.name}` : '-'
		}
	]);

	const labelPairs = $derived(Object.entries(pod.labels).sort(([a], [b]) => a.localeCompare(b)));

	const annotationPairs = $derived(
		Object.entries(pod.annotations).sort(([a], [b]) => a.localeCompare(b))
	);

	const tolerationColumns: TableColumn<TolerationInfo>[] = [
		{ key: 'key', label: 'Key', sortValue: (t) => t.key },
		{ key: 'value', label: 'Value', sortValue: (t) => t.value },
		{ key: 'operator', label: 'Operator', sortValue: (t) => t.operator },
		{ key: 'effect', label: 'Effect', sortValue: (t) => t.effect },
		{ key: 'seconds', label: 'Seconds', sortValue: (t) => t.seconds, align: 'right' }
	];

	const containerColumns: TableColumn<ContainerInfo>[] = [
		{ key: 'name', label: 'Container', sortValue: (c) => c.name },
		{ key: 'image', label: 'Image', sortValue: (c) => c.image },
		{ key: 'state', label: 'State', sortValue: (c) => c.state },
		{ key: 'ready', label: 'Ready', sortValue: (c) => c.ready },
		{ key: 'restarts', label: 'Restarts', sortValue: (c) => c.restarts, align: 'right' }
	];

	const eventColumns: TableColumn<ResourceEvent>[] = [
		{ key: 'type', label: 'Type', sortValue: (e) => e.type },
		{ key: 'reason', label: 'Reason', sortValue: (e) => e.reason },
		{ key: 'message', label: 'Message' },
		{ key: 'source', label: 'From', sortValue: (e) => e.source },
		{ key: 'count', label: 'Count', sortValue: (e) => e.count, align: 'right' },
		{ key: 'last', label: 'Last seen', sortValue: (e) => e.lastAt, align: 'right' }
	];

	const warnings = $derived(events.filter((e) => e.type === 'Warning').length);
</script>

<div class="mb-5 flex flex-wrap items-start justify-between gap-3">
	<div class="min-w-0">
		<div class="flex flex-wrap items-center gap-2">
			<h1 class="font-mono text-xl font-semibold">{name}</h1>
			<Badge tone={BADGE_TONE[pod.tone]} title={describePodStatus(pod.status)}>{pod.status}</Badge>
		</div>
		<p class="mt-1 text-xs text-ink-subtle">
			{pod.readyCount}/{pod.totalContainers} ready · {pod.restarts}
			{pod.restarts === 1 ? 'restart' : 'restarts'} · started {formatAge(pod.startTime)} ago
		</p>
	</div>

	<div class="flex items-center gap-3">
		<label class="flex items-center gap-2 text-sm text-ink-muted">
			<input type="checkbox" bind:checked={live} class="accent-accent-solid" />
			Auto-refresh
		</label>
		<Button
			size="sm"
			onclick={() => {
				podQuery.refresh();
				eventsQuery.refresh();
			}}
			title="Refresh now"
			aria-label="Refresh pod"
		>
			<RefreshCw size={16} aria-hidden="true" />
		</Button>
	</div>
</div>

<div class="max-w-5xl space-y-6">
	<section>
		<h2 class="mb-3 text-sm font-semibold">Overview</h2>

		<Card>
			<dl class="divide-y divide-line">
				{#each overview as item (item.label)}
					<div class="grid gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[14rem_1fr]">
						<dt class="text-sm text-ink-subtle">{item.label}</dt>
						<dd class="min-w-0 font-mono text-sm break-all">
							{#if item.href}
								<a href={item.href} class="hover:text-accent">{item.value}</a>
							{:else}
								{item.value}
							{/if}
						</dd>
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
										class="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-badge text-ink-muted"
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
			</dl>
		</Card>
	</section>

	<section>
		<h2 class="mb-3 text-sm font-semibold">
			Tolerations <span class="font-normal text-ink-subtle">({pod.tolerations.length})</span>
		</h2>

		<DataTable
			columns={tolerationColumns}
			rows={pod.tolerations}
			rowKey={(t) => t.id}
			noun="tolerations"
			pageSize={0}
		>
			{#snippet row(toleration)}
				<td class="px-4 py-2 font-mono text-xs">{toleration.key ?? '-'}</td>
				<td class="px-4 py-2 font-mono text-xs">{toleration.value ?? '-'}</td>
				<td class="px-4 py-2 text-xs">{toleration.operator ?? '-'}</td>
				<td class="px-4 py-2 text-xs">{toleration.effect ?? '-'}</td>
				<td class="px-4 py-2 text-right text-xs tabular-nums">
					{toleration.seconds ?? '-'}
				</td>
			{/snippet}

			{#snippet empty()}
				<EmptyState>This pod has no tolerations.</EmptyState>
			{/snippet}
		</DataTable>
	</section>

	<section>
		<h2 class="mb-3 text-sm font-semibold">
			Containers <span class="font-normal text-ink-subtle">({pod.containers.length})</span>
		</h2>

		<DataTable
			columns={containerColumns}
			rows={pod.containers}
			rowKey={(c) => `${c.isInit ? 'init' : 'main'}/${c.name}`}
			noun="containers"
			pageSize={0}
		>
			{#snippet row(container)}
				<td class="px-4 py-2">
					<span class="font-mono text-sm">{container.name}</span>
					{#if container.isInit}
						<Badge>init</Badge>
					{/if}
					{#if container.ports.length > 0}
						<div class="mt-0.5 font-mono text-xs text-ink-subtle">
							{container.ports.join(', ')}
						</div>
					{/if}
				</td>
				<td class="px-4 py-2 font-mono text-xs text-ink-muted">{container.image}</td>
				<td class="px-4 py-2">
					<Badge tone={BADGE_TONE[container.tone]}>{container.state}</Badge>
					{#if container.lastTerminated}
						<div class="mt-0.5 text-xs text-ink-subtle">
							last: {container.lastTerminated.reason}
							{#if container.lastTerminated.exitCode !== null}
								(exit {container.lastTerminated.exitCode})
							{/if}
						</div>
					{/if}
				</td>
				<td class="px-4 py-2">
					<span class={container.ready ? 'text-ok' : 'font-semibold text-danger'}>
						{container.ready ? 'yes' : 'no'}
					</span>
				</td>
				<td class="px-4 py-2 text-right tabular-nums">{container.restarts}</td>
			{/snippet}
		</DataTable>
	</section>

	<section>
		<h2 class="mb-3 text-sm font-semibold">
			Events
			<span class="font-normal text-ink-subtle">({events.length})</span>
			{#if warnings > 0}
				<Badge tone="red">{warnings} warning{warnings === 1 ? '' : 's'}</Badge>
			{/if}
		</h2>

		<DataTable
			columns={eventColumns}
			rows={events}
			rowKey={(e) => e.id}
			noun="events"
			search={(e) => `${e.type} ${e.reason} ${e.message} ${e.source}`}
			defaultSort={{ key: 'last', direction: 'desc' }}
			pageSize={10}
		>
			{#snippet row(event)}
				<td class="px-4 py-2">
					<Badge tone={event.type === 'Warning' ? 'red' : 'neutral'}>{event.type}</Badge>
				</td>
				<td class="px-4 py-2 font-medium">{event.reason}</td>
				<td class="px-4 py-2 text-xs text-ink-muted">{event.message}</td>
				<td class="px-4 py-2 text-xs text-ink-subtle">{event.source}</td>
				<td class="px-4 py-2 text-right tabular-nums">{event.count}</td>
				<td
					class="px-4 py-2 text-right text-ink-muted tabular-nums"
					title="first seen {event.firstAt?.toLocaleString() ?? '-'}"
				>
					{formatAge(event.lastAt)}
				</td>
			{/snippet}

			{#snippet empty()}
				<EmptyState>
					No events for this pod. Kubernetes discards events after about an hour.
				</EmptyState>
			{/snippet}
		</DataTable>
	</section>
</div>

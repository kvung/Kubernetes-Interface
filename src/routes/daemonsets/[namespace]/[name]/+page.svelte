<script lang="ts">
	import { page } from '$app/state';
	import {
		Alert,
		Badge,
		Button,
		Card,
		DataTable,
		EmptyState,
		LogViewer,
		Modal,
		WorkloadMetrics
	} from '$components';
	import type { TableColumn } from '$components';
	import { RefreshCw } from '$icons';
	import {
		getDaemonSet,
		listContexts,
		listDaemonSetEvents,
		listDaemonSetPods,
		restartDaemonSet,
		rollbackDaemonSet
	} from '$remote';
	import { describePodStatus, formatAge, startQueries } from '$utils';
	import type {
		ContainerSpec,
		ControllerRevisionInfo,
		DeploymentCondition,
		PodInfo,
		ResourceEvent,
		StatusTone,
		TolerationInfo
	} from '$lib/types';

	const namespace = $derived(page.params.namespace!);
	const name = $derived(page.params.name!);
	const ref = $derived({ namespace, name });

	const queries = $derived(
		startQueries({
			set: getDaemonSet(ref),
			pods: listDaemonSetPods(ref),
			events: listDaemonSetEvents(ref)
		})
	);

	const setQuery = $derived(queries.set);
	const podsQuery = $derived(queries.pods);
	const eventsQuery = $derived(queries.events);

	const data = $derived({
		set: await setQuery,
		pods: await podsQuery,
		events: await eventsQuery
	});

	const set = $derived(data.set);
	const pods = $derived(data.pods);
	const events = $derived(data.events);

	let live = $state(false);

	$effect(() => {
		if (!live) return;
		const timer = setInterval(refreshAll, 5000);
		return () => clearInterval(timer);
	});

	function refreshAll() {
		setQuery.refresh();
		podsQuery.refresh();
		eventsQuery.refresh();
	}

	const contexts = listContexts();
	const context = $derived(
		contexts.current?.contexts.find((c) => c.id === contexts.current?.activeId)
	);
	const tone = $derived(context?.protected ? ('danger' as const) : ('neutral' as const));

	const BADGE_TONE: Record<StatusTone, 'green' | 'amber' | 'red' | 'neutral'> = {
		ok: 'green',
		warn: 'amber',
		error: 'red',
		neutral: 'neutral'
	};

	let showLogs = $state(false);
	let showMetrics = $state(false);
	let confirmRestart = $state(false);
	let pendingRollback = $state<ControllerRevisionInfo | null>(null);
	let busy = $state(false);
	let actionFailure = $state<string | null>(null);

	const containerNames = $derived(set.containers.filter((c) => !c.isInit).map((c) => c.name));

	async function restart() {
		busy = true;
		actionFailure = null;
		try {
			await restartDaemonSet({ namespace, name });
			confirmRestart = false;
		} catch (err) {
			actionFailure = err instanceof Error ? err.message : 'Could not restart the daemon set.';
			confirmRestart = false;
		} finally {
			busy = false;
		}
	}

	async function rollback(revision: number) {
		busy = true;
		actionFailure = null;
		try {
			await rollbackDaemonSet({ namespace, name, revision });
			pendingRollback = null;
		} catch (err) {
			actionFailure = err instanceof Error ? err.message : 'Could not roll back the daemon set.';
			pendingRollback = null;
		} finally {
			busy = false;
		}
	}

	const labelPairs = $derived(Object.entries(set.labels).sort(([a], [b]) => a.localeCompare(b)));
	const annotationPairs = $derived(
		Object.entries(set.annotations).sort(([a], [b]) => a.localeCompare(b))
	);
	const selectorPairs = $derived(Object.entries(set.selector).sort(([a], [b]) => a.localeCompare(b)));
	const nodeSelectorPairs = $derived(
		Object.entries(set.nodeSelector).sort(([a], [b]) => a.localeCompare(b))
	);

	const overview = $derived([
		{ label: 'Namespace', value: set.namespace, href: `/ns/${set.namespace}` },
		{ label: 'Desired nodes', value: String(set.desired) },
		{ label: 'Current', value: String(set.current) },
		{ label: 'Ready', value: String(set.ready) },
		{ label: 'Up-to-date', value: String(set.updated) },
		{ label: 'Available', value: String(set.available) },
		{ label: 'Misscheduled', value: String(set.misscheduled) },
		{ label: 'Update strategy', value: set.updateStrategy },
		{
			label: 'Rolling update',
			value:
				set.updateStrategy === 'RollingUpdate'
					? `max unavailable ${set.maxUnavailable ?? '1'}${set.maxSurge ? `, max surge ${set.maxSurge}` : ''}`
					: '-'
		},
		{ label: 'Host network', value: set.hostNetwork ? 'yes' : 'no' },
		{ label: 'Min ready seconds', value: String(set.minReadySeconds) },
		{
			label: 'Revision history limit',
			value: set.revisionHistoryLimit !== null ? String(set.revisionHistoryLimit) : '-'
		},
		{ label: 'Created', value: set.createdAt?.toLocaleString() ?? '-' }
	]);

	const conditionColumns: TableColumn<DeploymentCondition>[] = [
		{ key: 'type', label: 'Type', sortValue: (c) => c.type },
		{ key: 'status', label: 'Status', sortValue: (c) => c.status },
		{ key: 'reason', label: 'Reason', sortValue: (c) => c.reason },
		{ key: 'message', label: 'Message' },
		{ key: 'updated', label: 'Last update', sortValue: (c) => c.lastUpdateAt, align: 'right' }
	];

	const podColumns: TableColumn<PodInfo>[] = [
		{ key: 'name', label: 'Name', sortValue: (p) => p.name },
		{ key: 'node', label: 'Node', sortValue: (p) => p.node },
		{ key: 'status', label: 'Status', sortValue: (p) => p.status },
		{ key: 'ready', label: 'Ready', sortValue: (p) => p.totalContainers - p.readyCount },
		{ key: 'restarts', label: 'Restarts', sortValue: (p) => p.restarts },
		{ key: 'ip', label: 'IP', sortValue: (p) => p.podIP },
		{ key: 'age', label: 'Age', sortValue: (p) => p.createdAt, align: 'right' }
	];

	const containerColumns: TableColumn<ContainerSpec>[] = [
		{ key: 'name', label: 'Container', sortValue: (c) => c.name },
		{ key: 'image', label: 'Image', sortValue: (c) => c.image },
		{ key: 'pullPolicy', label: 'Pull policy', sortValue: (c) => c.imagePullPolicy },
		{ key: 'ports', label: 'Ports' },
		{
			key: 'resources',
			label: 'Resources',
			title: 'Requests are what the scheduler reserves; limits are the hard ceiling.'
		},
		{ key: 'probes', label: 'Probes' }
	];

	const tolerationColumns: TableColumn<TolerationInfo>[] = [
		{ key: 'key', label: 'Key', sortValue: (t) => t.key },
		{ key: 'value', label: 'Value', sortValue: (t) => t.value },
		{ key: 'operator', label: 'Operator', sortValue: (t) => t.operator },
		{ key: 'effect', label: 'Effect', sortValue: (t) => t.effect },
		{ key: 'seconds', label: 'Seconds', sortValue: (t) => t.seconds, align: 'right' }
	];

	const revisionColumns: TableColumn<ControllerRevisionInfo>[] = [
		{ key: 'revision', label: 'Revision', sortValue: (r) => r.revision },
		{ key: 'image', label: 'Image' },
		{ key: 'created', label: 'Created', sortValue: (r) => r.createdAt, align: 'right' },
		{ key: 'actions', label: '', align: 'right' }
	];

	const eventColumns: TableColumn<ResourceEvent>[] = [
		{ key: 'type', label: 'Type', sortValue: (e) => e.type },
		{ key: 'reason', label: 'Reason', sortValue: (e) => e.reason },
		{ key: 'message', label: 'Message' },
		{ key: 'source', label: 'From', sortValue: (e) => e.source },
		{ key: 'count', label: 'Count', sortValue: (e) => e.count, align: 'right' },
		{ key: 'last', label: 'Last seen', sortValue: (e) => e.lastAt, align: 'right' }
	];

	function resourceLines(container: ContainerSpec): string[] {
		const quantities = (map: Record<string, string>) =>
			Object.entries(map)
				.map(([key, value]) => `${key} ${value}`)
				.join(', ');

		const lines = [];
		const requests = quantities(container.requests);
		const limits = quantities(container.limits);

		if (requests) lines.push(`req ${requests}`);
		if (limits) lines.push(`lim ${limits}`);

		return lines.length > 0 ? lines : ['-'];
	}

	const warnings = $derived(events.filter((e) => e.type === 'Warning').length);
</script>

<div class="mb-5 flex flex-wrap items-start justify-between gap-3">
	<div class="min-w-0">
		<div class="flex flex-wrap items-center gap-2">
			<h1 class="font-mono text-xl font-semibold">{name}</h1>
			<Badge tone={BADGE_TONE[set.tone]}>{set.status}</Badge>
		</div>
		<p class="text-ink-subtle mt-1 text-xs">
			{set.ready}/{set.desired} nodes ready · {set.updateStrategy} · created {formatAge(
				set.createdAt
			)} ago
		</p>
	</div>

	<div class="flex flex-wrap items-center gap-2">
		<Button size="sm" onclick={() => (showLogs = true)} disabled={pods.length === 0}>Logs</Button>
		<Button size="sm" onclick={() => (showMetrics = !showMetrics)}>
			{showMetrics ? 'Hide metrics' : 'Metrics'}
		</Button>
		<Button size="sm" tone="danger" onclick={() => (confirmRestart = true)}>Restart</Button>

		<label class="text-ink-muted ml-2 flex items-center gap-2 text-sm">
			<input type="checkbox" bind:checked={live} class="accent-accent-solid" />
			Auto-refresh
		</label>
		<Button size="sm" onclick={refreshAll} title="Refresh" aria-label="Refresh">
			<RefreshCw size={16} aria-hidden="true" />
		</Button>
	</div>
</div>

{#if actionFailure}
	<div class="mb-4"><Alert>{actionFailure}</Alert></div>
{/if}

{#if showMetrics}
	<WorkloadMetrics {namespace} {name} kind="DaemonSet" />
{/if}

<div class="space-y-6">
	<section>
		<h2 class="mb-3 text-sm font-semibold">Overview</h2>

		<Card>
			<dl class="divide-line divide-y">
				{#each overview as item (item.label)}
					<div class="grid gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[14rem_1fr]">
						<dt class="text-ink-subtle text-sm">{item.label}</dt>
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
					<dt class="text-ink-subtle text-sm">Node selector</dt>
					<dd class="min-w-0">
						{#if nodeSelectorPairs.length === 0}
							<span class="text-ink-subtle text-sm">all nodes</span>
						{:else}
							<div class="flex flex-wrap gap-1">
								{#each nodeSelectorPairs as [key, value] (key)}
									<span
										class="bg-surface-muted text-ink-muted text-badge rounded px-1.5 py-0.5 font-mono"
									>
										{key}: {value}
									</span>
								{/each}
							</div>
						{/if}
					</dd>
				</div>

				<div class="grid gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[14rem_1fr]">
					<dt class="text-ink-subtle text-sm">Selector</dt>
					<dd class="min-w-0">
						{#if selectorPairs.length === 0}
							<span class="text-ink-subtle font-mono text-sm">-</span>
						{:else}
							<div class="flex flex-wrap gap-1">
								{#each selectorPairs as [key, value] (key)}
									<span
										class="bg-surface-muted text-ink-muted text-badge rounded px-1.5 py-0.5 font-mono"
									>
										{key}: {value}
									</span>
								{/each}
							</div>
						{/if}
					</dd>
				</div>

				<div class="grid gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[14rem_1fr]">
					<dt class="text-ink-subtle text-sm">Labels</dt>
					<dd class="min-w-0">
						{#if labelPairs.length === 0}
							<span class="text-ink-subtle font-mono text-sm">-</span>
						{:else}
							<div class="flex flex-wrap gap-1">
								{#each labelPairs as [key, value] (key)}
									<span
										class="bg-surface-muted text-ink-muted text-badge rounded px-1.5 py-0.5 font-mono break-all"
									>
										{key}: {value}
									</span>
								{/each}
							</div>
						{/if}
					</dd>
				</div>

				<div class="grid gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[14rem_1fr]">
					<dt class="text-ink-subtle text-sm">Annotations</dt>
					<dd class="min-w-0">
						{#if annotationPairs.length === 0}
							<span class="text-ink-subtle font-mono text-sm">-</span>
						{:else}
							<div class="flex flex-wrap gap-1">
								{#each annotationPairs as [key, value] (key)}
									<span
										class="bg-surface-muted text-ink-muted text-badge rounded px-1.5 py-0.5 font-mono break-all"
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
			Conditions <span class="text-ink-subtle font-normal">({set.conditions.length})</span>
		</h2>

		<DataTable
			columns={conditionColumns}
			rows={set.conditions}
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
				<td class="text-ink-muted px-4 py-2 text-xs">{condition.message ?? '-'}</td>
				<td class="text-ink-muted px-4 py-2 text-right tabular-nums">
					{formatAge(condition.lastUpdateAt)}
				</td>
			{/snippet}

			{#snippet empty()}
				<EmptyState>
					No conditions reported. Daemon sets only publish conditions in specific failure
					scenarios.
				</EmptyState>
			{/snippet}
		</DataTable>
	</section>

	<section>
		<h2 class="mb-3 text-sm font-semibold">
			Pods <span class="text-ink-subtle font-normal">({pods.length})</span>
		</h2>

		<DataTable
			columns={podColumns}
			rows={pods}
			rowKey={(p) => p.name}
			noun="pods"
			defaultSort={{ key: 'node' }}
			pageSize={10}
		>
			{#snippet row(pod)}
				<td class="px-4 py-2">
					<a href="/pods/{namespace}/{pod.name}" class="hover:text-accent font-mono font-medium">
						{pod.name}
					</a>
				</td>
				<td class="px-4 py-2 font-mono text-xs">
					{#if pod.node}
						<a href="/nodes/{pod.node}" class="hover:text-accent">{pod.node}</a>
					{:else}
						<span class="text-danger">unscheduled</span>
					{/if}
				</td>
				<td class="px-4 py-2">
					<Badge tone={BADGE_TONE[pod.tone]} title={describePodStatus(pod.status)}>
						{pod.status}
					</Badge>
				</td>
				<td class="px-4 py-2 tabular-nums">
					<span class={pod.readyCount < pod.totalContainers ? 'text-danger font-semibold' : ''}>
						{pod.readyCount}/{pod.totalContainers}
					</span>
				</td>
				<td class="px-4 py-2 tabular-nums">
					<span class={pod.restarts > 0 ? 'text-ink' : 'text-ink-subtle'}>{pod.restarts}</span>
				</td>
				<td class="text-ink-muted px-4 py-2 font-mono text-xs">{pod.podIP ?? '-'}</td>
				<td class="text-ink-muted px-4 py-2 text-right tabular-nums">
					{formatAge(pod.createdAt)}
				</td>
			{/snippet}

			{#snippet empty()}
				<EmptyState>No pods match this daemon set's selector.</EmptyState>
			{/snippet}
		</DataTable>
	</section>

	<section>
		<h2 class="mb-3 text-sm font-semibold">
			Container spec <span class="text-ink-subtle font-normal">({set.containers.length})</span>
		</h2>

		<DataTable
			columns={containerColumns}
			rows={set.containers}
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
				</td>
				<td class="text-ink-muted max-w-[20rem] px-4 py-2">
					<div class="truncate font-mono text-xs" title={container.image}>{container.image}</div>
				</td>
				<td class="text-ink-muted px-4 py-2 text-xs">{container.imagePullPolicy}</td>
				<td class="text-ink-muted px-4 py-2 font-mono text-xs">
					{container.ports.length > 0 ? container.ports.join(', ') : '-'}
				</td>
				<td class="text-ink-muted px-4 py-2 text-xs">
					{#each resourceLines(container) as line (line)}
						<div>{line}</div>
					{/each}
				</td>
				<td class="text-ink-muted px-4 py-2 text-xs">
					{#if container.probes.length === 0}
						-
					{:else}
						{#each container.probes as probe (probe)}
							<div>{probe}</div>
						{/each}
					{/if}
				</td>
			{/snippet}
		</DataTable>
	</section>

	<section>
		<h2 class="mb-3 text-sm font-semibold">
			Tolerations <span class="text-ink-subtle font-normal">({set.tolerations.length})</span>
		</h2>

		<DataTable
			columns={tolerationColumns}
			rows={set.tolerations}
			rowKey={(t) => t.id}
			noun="tolerations"
			pageSize={0}
		>
			{#snippet row(toleration)}
				<td class="px-4 py-2 font-mono text-xs">{toleration.key ?? '-'}</td>
				<td class="px-4 py-2 font-mono text-xs">{toleration.value ?? '-'}</td>
				<td class="px-4 py-2 text-xs">{toleration.operator ?? '-'}</td>
				<td class="px-4 py-2 text-xs">{toleration.effect ?? '-'}</td>
				<td class="px-4 py-2 text-right text-xs tabular-nums">{toleration.seconds ?? '-'}</td>
			{/snippet}

			{#snippet empty()}
				<EmptyState>
					No tolerations. This daemon set will not schedule onto tainted nodes such as control
					plane hosts.
				</EmptyState>
			{/snippet}
		</DataTable>
	</section>

	<section>
		<h2 class="mb-3 text-sm font-semibold">
			Revision history <span class="text-ink-subtle font-normal">({set.revisions.length})</span>
		</h2>

		<DataTable
			columns={revisionColumns}
			rows={set.revisions}
			rowKey={(r) => r.id}
			noun="revisions"
			defaultSort={{ key: 'revision', direction: 'desc' }}
			pageSize={10}
		>
			{#snippet row(revision)}
				<td class="px-4 py-2">
					<span class="font-mono text-sm font-medium">#{revision.revision}</span>
					{#if revision.current}
						<Badge tone="green">current</Badge>
					{/if}
				</td>
				<td class="text-ink-muted max-w-[22rem] px-4 py-2">
					{#if revision.images.length === 0}
						<span class="text-ink-subtle text-xs">-</span>
					{:else}
						{#each revision.images as image (image)}
							<div class="truncate font-mono text-xs" title={image}>{image}</div>
						{/each}
					{/if}
				</td>
				<td
					class="text-ink-muted px-4 py-2 text-right tabular-nums"
					title={revision.createdAt?.toLocaleString() ?? ''}
				>
					{formatAge(revision.createdAt)}
				</td>
				<td class="px-4 py-2 text-right">
					{#if !revision.current}
						<Button size="sm" onclick={() => (pendingRollback = revision)}>Roll back</Button>
					{/if}
				</td>
			{/snippet}

			{#snippet empty()}
				<EmptyState>No controller revisions found.</EmptyState>
			{/snippet}
		</DataTable>
	</section>

	<section>
		<h2 class="mb-3 text-sm font-semibold">
			Events
			<span class="text-ink-subtle font-normal">({events.length})</span>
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
				<td class="text-ink-muted px-4 py-2 text-xs">{event.message}</td>
				<td class="text-ink-subtle px-4 py-2 text-xs">{event.source}</td>
				<td class="px-4 py-2 text-right tabular-nums">{event.count}</td>
				<td class="text-ink-muted px-4 py-2 text-right tabular-nums">
					{formatAge(event.lastAt)}
				</td>
			{/snippet}

			{#snippet empty()}
				<EmptyState>
					No events for this daemon set. Kubernetes discards events after about an hour.
				</EmptyState>
			{/snippet}
		</DataTable>
	</section>
</div>

{#if showLogs}
	<LogViewer {namespace} {pods} containers={containerNames} onclose={() => (showLogs = false)} />
{/if}

{#if confirmRestart}
	<Modal
		title="Restart {name}?"
		dismissible={!busy}
		onclose={() => !busy && (confirmRestart = false)}
	>
		{#snippet subtitle()}
			Rolling restart in <span class="font-mono">{namespace}</span> on
			<span class="font-semibold {context?.protected ? 'text-danger' : ''}">
				{context?.env ?? 'the current cluster'}
			</span>.
		{/snippet}

		<p class="text-sm">
			The pod on each of the {set.desired} matching {set.desired === 1 ? 'node' : 'nodes'} is replaced,
			at most {set.maxUnavailable ?? '1'} at a time.
		</p>

		{#if set.hostNetwork}
			<div class="mt-3">
				<Alert tone="amber">
					This daemon set uses the host network. Restarting briefly interrupts whatever it
					provides on each node — for networking or storage agents that can affect workloads
					running there.
				</Alert>
			</div>
		{/if}

		{#snippet footer()}
			<Button size="lg" onclick={() => (confirmRestart = false)} disabled={busy}>Cancel</Button>
			<Button variant="primary" {tone} size="lg" onclick={restart} disabled={busy}>
				{busy ? 'Restarting…' : 'Restart'}
			</Button>
		{/snippet}
	</Modal>
{/if}

{#if pendingRollback}
	{@const target = pendingRollback}
	<Modal
		title="Roll back to revision #{target.revision}?"
		dismissible={!busy}
		onclose={() => !busy && (pendingRollback = null)}
	>
		{#snippet subtitle()}
			Changing <span class="font-mono">{name}</span> in
			<span class="font-mono">{namespace}</span>
			on
			<span class="font-semibold {context?.protected ? 'text-danger' : ''}">
				{context?.env ?? 'the current cluster'}
			</span>.
		{/snippet}

		{#snippet notice()}
			{#if context?.protected}
				<Alert flush>This is {context.env}, a protected environment.</Alert>
			{/if}
		{/snippet}

		<dl class="divide-line divide-y text-sm">
			<div class="grid gap-x-4 py-2 sm:grid-cols-[8rem_1fr]">
				<dt class="text-ink-subtle">From</dt>
				<dd class="font-mono break-all">{set.images.join(', ') || '-'}</dd>
			</div>
			<div class="grid gap-x-4 py-2 sm:grid-cols-[8rem_1fr]">
				<dt class="text-ink-subtle">To</dt>
				<dd class="font-mono break-all">{target.images.join(', ') || '-'}</dd>
			</div>
		</dl>

		<p class="text-ink-muted mt-3 text-sm">
			The pod is replaced on all {set.desired} matching {set.desired === 1 ? 'node' : 'nodes'}, at
			most {set.maxUnavailable ?? '1'} at a time.
		</p>

		{#snippet footer()}
			<Button size="lg" onclick={() => (pendingRollback = null)} disabled={busy}>Cancel</Button>
			<Button
				variant="primary"
				tone="danger"
				size="lg"
				onclick={() => rollback(target.revision)}
				disabled={busy}
			>
				{busy ? 'Rolling back…' : 'Roll back'}
			</Button>
		{/snippet}
	</Modal>
{/if}

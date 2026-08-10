<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import {
		Badge,
		Button,
		ConfirmDestructive,
		DataTable,
		EmptyState,
		SearchInput
	} from '$components';
	import type { TableColumn } from '$components';
	import { deleteNamespace, listContexts, listPods, listSecrets } from '$remote';
	import { describePodStatus, formatAge, formatBytes, isSystemNamespace, startQueries } from '$utils';
	import type { PodInfo, StatusTone } from '$lib/types';

	const namespace = $derived(page.params.namespace!);

	let filter = $state('');
	let showNoise = $state(false);

	const queries = $derived(
		startQueries({ secrets: listSecrets(namespace), pods: listPods(namespace) })
	);

	const secretsQuery = $derived(queries.secrets);
	const podsQuery = $derived(queries.pods);

	const data = $derived({ secrets: await secretsQuery, pods: await podsQuery });

	const secrets = $derived(data.secrets);
	const pods = $derived(data.pods);

	const noiseCount = $derived(secrets.filter((s) => s.noise).length);

	const BADGE_TONE: Record<StatusTone, 'green' | 'amber' | 'red' | 'neutral'> = {
		ok: 'green',
		warn: 'amber',
		error: 'red',
		neutral: 'neutral'
	};

	const podColumns: TableColumn<PodInfo>[] = [
		{ key: 'name', label: 'Name', sortValue: (p) => p.name },
		{ key: 'status', label: 'Status', sortValue: (p) => p.status },
		{ key: 'ready', label: 'Ready', sortValue: (p) => p.totalContainers - p.readyCount },
		{ key: 'restarts', label: 'Restarts', sortValue: (p) => p.restarts },
		{ key: 'ip', label: 'IP', sortValue: (p) => p.podIP },
		{ key: 'age', label: 'Age', sortValue: (p) => p.createdAt, align: 'right' }
	];

	const shown = $derived(
		secrets
			.filter((s) => showNoise || !s.noise)
			.filter((s) => s.name.toLowerCase().includes(filter.trim().toLowerCase()))
	);

	const contexts = listContexts();
	const context = $derived(
		contexts.current?.contexts.find((c) => c.id === contexts.current?.activeId)
	);

	const deletable = $derived(!isSystemNamespace(namespace));

	let confirming = $state(false);
	let deleting = $state(false);
	let deleteFailure = $state<string | null>(null);

	async function remove() {
		deleting = true;
		deleteFailure = null;
		try {
			await deleteNamespace(namespace);
			confirming = false;
			await goto('/');
		} catch (err) {
			deleteFailure = err instanceof Error ? err.message : 'Could not delete the namespace.';
		} finally {
			deleting = false;
		}
	}
</script>

<div class="mb-5 flex flex-wrap items-baseline justify-between gap-3">
	<h1 class="font-mono text-xl font-semibold">{namespace}</h1>
	<div class="flex items-center gap-2">
		<SearchInput bind:value={filter} placeholder="Filter secrets…" label="Filter secrets" />
		{#if deletable}
			<Button
				variant="secondary"
				tone="danger"
				onclick={() => {
					deleteFailure = null;
					confirming = true;
				}}
			>
				Delete namespace
			</Button>
		{/if}
	</div>
</div>

<section class="mb-8">
	<h2 class="mb-3 text-sm font-semibold">
		Pods <span class="text-ink-subtle font-normal">({pods.length})</span>
	</h2>

	<DataTable
		columns={podColumns}
		rows={pods}
		rowKey={(p) => p.name}
		noun="pods"
		search={(p) => `${p.name} ${p.status} ${p.podIP ?? ''} ${p.node ?? ''}`}
		defaultSort={{ key: 'name' }}
		pageSize={10}
	>
		{#snippet row(pod)}
			<td class="px-4 py-2">
				<a href="/pods/{namespace}/{pod.name}" class="hover:text-accent font-mono font-medium">
					{pod.name}
				</a>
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
			<td class="text-ink-muted px-4 py-2 font-mono text-xs">{pod.podIP ?? '-'}</td>
			<td
				class="text-ink-muted px-4 py-2 text-right tabular-nums"
				title={pod.createdAt?.toLocaleString() ?? ''}
			>
				{formatAge(pod.createdAt)}
			</td>
		{/snippet}

		{#snippet empty()}
			<EmptyState>No pods running in this namespace.</EmptyState>
		{/snippet}
	</DataTable>
</section>

<h2 class="mb-3 text-sm font-semibold">
	Secrets <span class="text-ink-subtle font-normal">({secrets.length})</span>
</h2>

{#if noiseCount > 0}
	<label class="mb-3 flex items-center gap-2 text-sm text-ink-muted">
		<input type="checkbox" bind:checked={showNoise} class="accent-accent-solid" />
		Show {noiseCount} machine-managed {noiseCount === 1 ? 'secret' : 'secrets'} (Helm releases, service-account
		tokens)
	</label>
{/if}

{#if shown.length === 0}
	<EmptyState>No secrets to show.</EmptyState>
{:else}
	<ul
		class="panel divide-line divide-y overflow-hidden"
	>
		{#each shown as secret (secret.name)}
			<li>
				<a
					href="/ns/{namespace}/secrets/{secret.name}"
					class="hover:bg-surface-muted flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 transition"
				>
					<div class="min-w-0">
						<div class="flex items-center gap-2">
							<span class="font-mono text-sm font-medium">{secret.name}</span>
							{#if secret.readOnlyReason}
								<Badge tone="amber">
									{secret.readOnlyReason === 'immutable' ? 'immutable' : 'managed'}
								</Badge>
							{/if}
						</div>
						<p class="mt-0.5 truncate text-xs text-ink-subtle">
							{secret.keys.length}
							{secret.keys.length === 1 ? 'key' : 'keys'}
							{#if secret.keys.length > 0}
								· <span class="font-mono">{secret.keys.slice(0, 4).join(', ')}</span
								>{#if secret.keys.length > 4}<span> +{secret.keys.length - 4} more</span>{/if}
							{/if}
						</p>
					</div>
					<div class="text-right text-xs text-ink-subtle">
						<div class="font-mono">{secret.type}</div>
						<div>{formatBytes(secret.totalBytes)}</div>
					</div>
				</a>
			</li>
		{/each}
	</ul>
{/if}

{#if confirming}
	<ConfirmDestructive
		title="Delete namespace {namespace}?"
		confirmText={namespace}
		confirmLabel="Delete namespace"
		{context}
		busy={deleting}
		failure={deleteFailure}
		onconfirm={remove}
		oncancel={() => !deleting && (confirming = false)}
	>
		{#snippet intro()}
			Deleting from
			<span class="font-semibold {context?.protected ? 'text-danger' : ''}">
				{context?.env ?? 'the current cluster'}
			</span>.
		{/snippet}

		<p class="text-sm">
			This deletes the namespace and <strong>everything inside it</strong> - all
			{secrets.length}
			{secrets.length === 1 ? 'secret' : 'secrets'} shown here, plus every config map, deployment, service,
			and persistent volume claim. It cannot be undone.
		</p>
	</ConfirmDestructive>
{/if}

<script lang="ts">
	import { Badge, Button, DataTable, EmptyState } from '$components';
	import type { TableColumn } from '$components';
	import { createNamespace, listContexts, listNamespaces } from '$remote';
	import { formatAge } from '$utils';
	import type { NamespaceInfo } from '$lib/types';
	import CreateNamespaceModal from './CreateNamespaceModal.svelte';

	const columns: TableColumn<NamespaceInfo>[] = [
		{ key: 'name', label: 'Name', sortValue: (ns) => ns.name },
		{ key: 'status', label: 'Status', sortValue: (ns) => ns.phase },
		{ key: 'labels', label: 'Labels', sortValue: (ns) => Object.keys(ns.labels).length },
		{ key: 'age', label: 'Age', sortValue: (ns) => ns.createdAt, align: 'right' }
	];

	const labelPairs = (ns: NamespaceInfo) =>
		Object.entries(ns.labels).sort(([a], [b]) => a.localeCompare(b));

	const namespaces = $derived(await listNamespaces());

	const contexts = listContexts();
	const context = $derived(
		contexts.current?.contexts.find((c) => c.id === contexts.current?.activeId)
	);

	let creating = $state(false);
	let busy = $state(false);
	let failure = $state<string | null>(null);

	function openCreate() {
		failure = null;
		creating = true;
	}

	async function create(name: string) {
		busy = true;
		failure = null;
		try {
			await createNamespace(name);
			creating = false;
		} catch (err) {
			failure = err instanceof Error ? err.message : 'Could not create the namespace.';
		} finally {
			busy = false;
		}
	}
</script>

<div class="mb-5 flex flex-wrap items-baseline justify-between gap-3">
	<h1 class="text-xl font-semibold">Namespaces</h1>
	<Button variant="primary" onclick={openCreate}>New namespace</Button>
</div>

<DataTable
	{columns}
	rows={namespaces}
	rowKey={(ns) => ns.name}
	noun="namespaces"
	search={(ns) =>
		`${ns.name} ${Object.entries(ns.labels)
			.map(([k, v]) => `${k}: ${v}`)
			.join(' ')}`}
	defaultSort={{ key: 'name' }}
>
	{#snippet row(ns)}
		<td class="px-4 py-2">
			<a href="/ns/{ns.name}" class="font-mono font-medium hover:text-accent">{ns.name}</a>
		</td>
		<td class="px-4 py-2">
			{#if ns.phase === 'Terminating'}
				<Badge tone="amber">terminating</Badge>
			{:else}
				<Badge tone="green">active</Badge>
			{/if}
		</td>
		<td class="px-4 py-2">
			{#if labelPairs(ns).length === 0}
				<span class="text-xs text-ink-subtle">-</span>
			{:else}
				<div class="flex flex-wrap gap-1">
					{#each labelPairs(ns) as [key, value] (key)}
						<span
							class="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-badge text-ink-muted"
							title="{key}: {value}"
						>
							{key}: {value}
						</span>
					{/each}
				</div>
			{/if}
		</td>
		<td
			class="px-4 py-2 text-right text-ink-muted tabular-nums"
			title={ns.createdAt?.toLocaleString() ?? ''}
		>
			{formatAge(ns.createdAt)}
		</td>
	{/snippet}

	{#snippet empty()}
		<EmptyState>No namespaces in this cluster.</EmptyState>
	{/snippet}
</DataTable>

{#if creating}
	<CreateNamespaceModal
		existingNames={namespaces.map((ns) => ns.name)}
		{context}
		{busy}
		{failure}
		onconfirm={create}
		oncancel={() => (creating = false)}
	/>
{/if}

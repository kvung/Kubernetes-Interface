<script lang="ts">
	import { Alert, Badge, Button, DataTable, EmptyState, Modal } from '$components';
	import type { TableColumn } from '$components';
	import { createNamespace, listContexts, listNamespaces } from '$remote';
	import { formatAge } from '$utils';
	import type { NamespaceInfo } from '$lib/types';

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
	const tone = $derived(context?.protected ? ('danger' as const) : ('neutral' as const));

	let creating = $state(false);
	let newName = $state('');
	let busy = $state(false);
	let failure = $state<string | null>(null);

	const NAME_PATTERN = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/;

	const nameError = $derived.by(() => {
		const name = newName.trim();
		if (!name) return null;
		if (name.length > 63) return 'Namespace names are at most 63 characters.';
		if (!NAME_PATTERN.test(name))
			return 'Use lowercase letters, digits and dashes, starting and ending with a letter or digit.';
		if (namespaces.some((ns) => ns.name === name)) return 'That namespace already exists.';
		return null;
	});

	function openCreate() {
		newName = '';
		failure = null;
		creating = true;
	}

	async function create() {
		const name = newName.trim();
		if (!name || nameError) return;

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
	search={(ns) => `${ns.name} ${Object.entries(ns.labels).map(([k, v]) => `${k}: ${v}`).join(' ')}`}
	defaultSort={{ key: 'name' }}
>
	{#snippet row(ns)}
		<td class="px-4 py-2">
			<a href="/ns/{ns.name}" class="hover:text-accent font-mono font-medium">{ns.name}</a>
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
				<span class="text-ink-subtle text-xs">-</span>
			{:else}
				<div class="flex flex-wrap gap-1">
					{#each labelPairs(ns) as [key, value] (key)}
						<span
							class="rounded bg-surface-muted text-ink-muted px-1.5 py-0.5 font-mono text-badge"
							title="{key}: {value}"
						>
							{key}: {value}
						</span>
					{/each}
				</div>
			{/if}
		</td>
		<td
			class="text-ink-muted px-4 py-2 text-right tabular-nums"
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
	<Modal title="New namespace" dismissible={!busy} onclose={() => !busy && (creating = false)}>
		{#snippet subtitle()}
			Created in
			<span class="font-semibold {context?.protected ? 'text-danger' : ''}">
				{context?.env ?? 'the current cluster'}
			</span>.
		{/snippet}

		<label class="block">
			<span class="text-ink-muted text-sm">Name</span>
			<input
				bind:value={newName}
				onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), create())}
				disabled={busy}
				placeholder="my-namespace"
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
				aria-label="Namespace name"
				aria-invalid={nameError ? 'true' : undefined}
				class="field mt-1.5 w-full font-mono"
			/>
		</label>
		{#if nameError}
			<p class="text-danger mt-1.5 text-xs">{nameError}</p>
		{/if}

		{#if failure}
			<div class="mt-4"><Alert>{failure}</Alert></div>
		{/if}

		{#snippet footer()}
			<Button size="lg" onclick={() => (creating = false)} disabled={busy}>Cancel</Button>
			<Button
				variant="primary"
				{tone}
				size="lg"
				onclick={create}
				disabled={busy || !newName.trim() || !!nameError}
			>
				{busy ? 'Creating…' : 'Create'}
			</Button>
		{/snippet}
	</Modal>
{/if}

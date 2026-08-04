<script lang="ts">
	import { Alert, Badge, Button, EmptyState, Modal, SearchInput } from '$components';
	import { createNamespace, listContexts, listNamespaces } from '$remote';

	let filter = $state('');

	const namespaces = $derived(await listNamespaces());
	const shown = $derived(
		namespaces.filter((ns) => ns.name.toLowerCase().includes(filter.trim().toLowerCase()))
	);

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
	<div class="flex items-center gap-2">
		<SearchInput bind:value={filter} placeholder="Filter namespaces…" label="Filter namespaces" />
		<Button variant="primary" onclick={openCreate}>New namespace</Button>
	</div>
</div>

{#if shown.length === 0}
	<EmptyState>
		{namespaces.length === 0
			? 'No namespaces in this cluster.'
			: `No namespace matches "${filter}".`}
	</EmptyState>
{:else}
	<ul class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
		{#each shown as ns (ns.name)}
			{@const terminating = ns.phase === 'Terminating'}
			<li>
				<a
					href="/ns/{ns.name}"
					class="panel hover:border-accent flex items-center gap-2 px-4 py-3 transition hover:shadow-sm
						{terminating ? 'opacity-60' : ''}"
				>
					<span class="min-w-0 flex-1 truncate font-mono text-sm font-medium">{ns.name}</span>
					{#if terminating}
						<Badge tone="amber">terminating</Badge>
					{/if}
				</a>
			</li>
		{/each}
	</ul>
{/if}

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

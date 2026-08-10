<script lang="ts">
	import { page } from '$app/state';
	import { Alert, Button, ConfirmDiff, ConsumerList, SecretEditor } from '$components';
	import { diffEntries, startQueries } from '$utils';
	import { findConsumers, getSecret, listContexts, saveSecret } from '$remote';
	import type { SecretEntry } from '$lib/types';

	const namespace = $derived(page.params.namespace!);
	const name = $derived(page.params.name!);

	const queries = $derived(
		startQueries({
			secret: getSecret({ namespace, name }),
			consumers: findConsumers({ namespace, secretName: name })
		})
	);

	const secretQuery = $derived(queries.secret);
	const consumersQuery = $derived(queries.consumers);

	const data = $derived({ secret: await secretQuery, consumers: await consumersQuery });

	const secret = $derived(data.secret);
	const consumers = $derived(data.consumers);

	const contexts = listContexts();
	const context = $derived(
		contexts.current?.contexts.find((c) => c.id === contexts.current?.activeId)
	);

	const editable = $derived(secret.readOnlyReason === null);

	let draft = $state<SecretEntry[]>([]);
	let seededFrom = $state('');

	$effect(() => {
		const revision = `${namespace}/${name}@${secret.resourceVersion}`;
		if (seededFrom === revision) return;

		draft = secret.entries.map((entry) => ({ ...entry }));
		seededFrom = revision;
	});

	const changes = $derived(diffEntries(secret.entries, draft));
	const dirty = $derived(changes.length > 0);

	let confirming = $state(false);
	let saving = $state(false);
	let failure = $state<string | null>(null);
	let saved = $state(false);

	async function apply() {
		saving = true;
		failure = null;
		try {
			await saveSecret({
				namespace,
				name,
				resourceVersion: secret.resourceVersion,
				entries: draft
			});
			confirming = false;
			saved = true;
			setTimeout(() => (saved = false), 4000);
		} catch (err) {
			failure = err instanceof Error ? err.message : 'Could not save the secret.';
			confirming = false;
		} finally {
			saving = false;
		}
	}

	function discard() {
		draft = secret.entries.map((entry) => ({ ...entry }));
	}
</script>

<div class="mb-5 flex flex-wrap items-start justify-between gap-3">
	<div>
		<h1 class="font-mono text-xl font-semibold">{name}</h1>
		<p class="mt-1 text-xs text-ink-subtle">
			<span class="font-mono">{secret.type}</span>
			· {secret.entries.length}
			{secret.entries.length === 1 ? 'key' : 'keys'}
		</p>
	</div>

	{#if editable}
		<div class="flex items-center gap-2">
			{#if saved}
				<span class="text-sm font-medium text-ok">Saved</span>
			{/if}
			<Button onclick={discard} disabled={!dirty}>Discard</Button>
			<Button variant="primary" onclick={() => (confirming = true)} disabled={!dirty}>
				Review {changes.length}
				{changes.length === 1 ? 'change' : 'changes'}
			</Button>
		</div>
	{/if}
</div>

{#if !editable}
	<div class="mb-4">
		<Alert tone="amber">
			{#if secret.readOnlyReason === 'immutable'}
				This secret is marked immutable, so Kubernetes will not accept updates to it.
			{:else}
				This secret is managed by Kubernetes and must not be edited by hand.
			{/if}
			It is shown read-only.
		</Alert>
	</div>
{/if}

{#if failure}
	<div class="mb-4">
		<Alert>{failure}</Alert>
	</div>
{/if}

<div class="max-w-5xl space-y-6">
	<SecretEditor bind:entries={draft} disabled={!editable} />

	<ConsumerList {consumers} {namespace} secretName={name} {context} {dirty} />
</div>

{#if confirming}
	<ConfirmDiff
		{changes}
		{namespace}
		{name}
		{context}
		{saving}
		onconfirm={apply}
		oncancel={() => !saving && (confirming = false)}
	/>
{/if}

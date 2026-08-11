<script lang="ts">
	import Alert from '$components/Alert';
	import Button from '$components/Button';
	import Modal from '$components/Modal';
	import type { ContextRef } from '$lib/types';

	type Props = {
		existingNames: string[];
		context: ContextRef | undefined;
		busy: boolean;
		failure: string | null;
		onconfirm: (name: string) => void;
		oncancel: () => void;
	};

	let { existingNames, context, busy, failure, onconfirm, oncancel }: Props = $props();

	const tone = $derived(context?.protected ? ('danger' as const) : ('neutral' as const));

	const NAME_PATTERN = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/;

	let newName = $state('');

	const nameError = $derived.by(() => {
		const name = newName.trim();
		if (!name) return null;
		if (name.length > 63) return 'Namespace names are at most 63 characters.';
		if (!NAME_PATTERN.test(name))
			return 'Use lowercase letters, digits and dashes, starting and ending with a letter or digit.';
		if (existingNames.includes(name)) return 'That namespace already exists.';
		return null;
	});

	function submit() {
		const name = newName.trim();
		if (!name || nameError) return;
		onconfirm(name);
	}
</script>

<Modal title="New namespace" dismissible={!busy} onclose={() => !busy && oncancel()}>
	{#snippet subtitle()}
		Created in
		<span class="font-semibold {context?.protected ? 'text-danger' : ''}">
			{context?.env ?? 'the current cluster'}
		</span>.
	{/snippet}

	<label class="block">
		<span class="text-sm text-ink-muted">Name</span>
		<input
			bind:value={newName}
			onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), submit())}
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
		<p class="mt-1.5 text-xs text-danger">{nameError}</p>
	{/if}

	{#if failure}
		<div class="mt-4"><Alert>{failure}</Alert></div>
	{/if}

	{#snippet footer()}
		<Button size="lg" onclick={oncancel} disabled={busy}>Cancel</Button>
		<Button
			variant="primary"
			{tone}
			size="lg"
			onclick={submit}
			disabled={busy || !newName.trim() || !!nameError}
		>
			{busy ? 'Creating…' : 'Create'}
		</Button>
	{/snippet}
</Modal>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import Alert from '$components/Alert';
	import Button from '$components/Button';
	import Modal from '$components/Modal';
	import type { ContextRef } from '$lib/types';

	type Props = {
		title: string;
		confirmText: string;
		confirmLabel?: string;
		busyLabel?: string;
		context: ContextRef | undefined;
		busy?: boolean;
		failure?: string | null;
		onconfirm: () => void;
		oncancel: () => void;
		intro?: Snippet;
		children: Snippet;
	};

	let {
		title,
		confirmText,
		confirmLabel = 'Delete',
		busyLabel = 'Deleting…',
		context,
		busy = false,
		failure = null,
		onconfirm,
		oncancel,
		intro,
		children
	}: Props = $props();

	let typed = $state('');

	const matches = $derived(typed === confirmText);
</script>

<Modal {title} dismissible={!busy} onclose={oncancel}>
	{#snippet subtitle()}
		{@render intro?.()}
	{/snippet}

	{#snippet notice()}
		{#if context?.protected}
			<Alert flush>This is {context.env}, a protected environment.</Alert>
		{/if}
	{/snippet}

	{@render children()}

	{#if failure}
		<div class="mt-4">
			<Alert>{failure}</Alert>
		</div>
	{/if}

	<label class="mt-4 block">
		<span class="text-sm text-ink-muted">
			Type <span class="font-mono font-semibold text-ink">{confirmText}</span> to confirm
		</span>
		<input
			bind:value={typed}
			disabled={busy}
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
			aria-label="Type {confirmText} to confirm"
			class="field mt-1.5 w-full font-mono"
		/>
	</label>

	{#snippet footer()}
		<Button size="lg" onclick={oncancel} disabled={busy}>Cancel</Button>
		<Button
			variant="primary"
			tone="danger"
			size="lg"
			disabled={busy || !matches}
			onclick={onconfirm}
		>
			{busy ? busyLabel : confirmLabel}
		</Button>
	{/snippet}
</Modal>

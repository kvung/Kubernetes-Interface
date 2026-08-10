<script lang="ts">
	import Alert from '$components/Alert';
	import Button from '$components/Button';
	import Modal from '$components/Modal';
	import type { ContextRef, DeploymentRevision } from '$lib/types';

	type Props = {
		namespace: string;
		name: string;
		currentRevision: number | null;
		currentImages: string[];
		target: DeploymentRevision;
		context: ContextRef | undefined;
		busy: boolean;
		onconfirm: () => void;
		oncancel: () => void;
	};

	let {
		namespace,
		name,
		currentRevision,
		currentImages,
		target,
		context,
		busy,
		onconfirm,
		oncancel
	}: Props = $props();
</script>

<Modal
	title="Roll back to revision #{target.revision}?"
	dismissible={!busy}
	onclose={() => !busy && oncancel()}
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
			<dd class="font-mono break-all">
				#{currentRevision} · {currentImages.join(', ')}
			</dd>
		</div>
		<div class="grid gap-x-4 py-2 sm:grid-cols-[8rem_1fr]">
			<dt class="text-ink-subtle">To</dt>
			<dd class="font-mono break-all">#{target.revision} · {target.images.join(', ')}</dd>
		</div>
	</dl>

	<p class="text-ink-muted mt-3 text-sm">
		This restores the pod template from revision #{target.revision} and starts a new rollout. The
		revision number moves forward - it does not reuse #{target.revision}.
	</p>

	{#snippet footer()}
		<Button size="lg" onclick={oncancel} disabled={busy}>Cancel</Button>
		<Button variant="primary" tone="danger" size="lg" onclick={onconfirm} disabled={busy}>
			{busy ? 'Rolling back…' : 'Roll back'}
		</Button>
	{/snippet}
</Modal>

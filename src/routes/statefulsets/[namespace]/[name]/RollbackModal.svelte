<script lang="ts">
	import Alert from '$components/Alert';
	import Button from '$components/Button';
	import Modal from '$components/Modal';
	import type { ContextRef, ControllerRevisionInfo } from '$lib/types';

	type Props = {
		namespace: string;
		name: string;
		currentImages: string[];
		target: ControllerRevisionInfo;
		context: ContextRef | undefined;
		busy: boolean;
		onconfirm: () => void;
		oncancel: () => void;
	};

	let { namespace, name, currentImages, target, context, busy, onconfirm, oncancel }: Props =
		$props();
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

	<dl class="divide-y divide-line text-sm">
		<div class="grid gap-x-4 py-2 sm:grid-cols-[8rem_1fr]">
			<dt class="text-ink-subtle">From</dt>
			<dd class="font-mono break-all">{currentImages.join(', ') || '-'}</dd>
		</div>
		<div class="grid gap-x-4 py-2 sm:grid-cols-[8rem_1fr]">
			<dt class="text-ink-subtle">To</dt>
			<dd class="font-mono break-all">{target.images.join(', ') || '-'}</dd>
		</div>
	</dl>

	<Alert tone="amber">
		This restores the pod template only. <strong>Persistent volumes are not rolled back</strong> -
		each pod reattaches its existing data, so anything the newer version wrote to disk stays as it
		is. If that data is not readable by revision #{target.revision}, the pods will fail to start.
	</Alert>

	<p class="mt-3 text-sm text-ink-muted">
		Pods are replaced one at a time in reverse ordinal order, waiting for each to become ready.
	</p>

	{#snippet footer()}
		<Button size="lg" onclick={oncancel} disabled={busy}>Cancel</Button>
		<Button variant="primary" tone="danger" size="lg" onclick={onconfirm} disabled={busy}>
			{busy ? 'Rolling back…' : 'Roll back'}
		</Button>
	{/snippet}
</Modal>

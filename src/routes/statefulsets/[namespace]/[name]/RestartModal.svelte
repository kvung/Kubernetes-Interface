<script lang="ts">
	import Button from '$components/Button';
	import Modal from '$components/Modal';
	import type { ContextRef } from '$lib/types';

	type Props = {
		namespace: string;
		name: string;
		context: ContextRef | undefined;
		busy: boolean;
		onconfirm: () => void;
		oncancel: () => void;
	};

	let { namespace, name, context, busy, onconfirm, oncancel }: Props = $props();

	const tone = $derived(context?.protected ? ('danger' as const) : ('neutral' as const));
</script>

<Modal title="Restart {name}?" dismissible={!busy} onclose={() => !busy && oncancel()}>
	{#snippet subtitle()}
		Rolling restart in <span class="font-mono">{namespace}</span> on
		<span class="font-semibold {context?.protected ? 'text-danger' : ''}">
			{context?.env ?? 'the current cluster'}
		</span>.
	{/snippet}

	<p class="text-sm">
		Pods are replaced one at a time, in reverse ordinal order, waiting for each to become ready
		before moving on. Each replacement keeps its name and reattaches its own persistent volume.
	</p>

	{#snippet footer()}
		<Button size="lg" onclick={oncancel} disabled={busy}>Cancel</Button>
		<Button variant="primary" {tone} size="lg" onclick={onconfirm} disabled={busy}>
			{busy ? 'Restarting…' : 'Restart'}
		</Button>
	{/snippet}
</Modal>

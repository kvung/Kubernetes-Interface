<script lang="ts">
	import Button from '$components/Button';
	import Modal from '$components/Modal';
	import type { ContextRef } from '$lib/types';

	type Props = {
		namespace: string;
		name: string;
		desired: number;
		context: ContextRef | undefined;
		busy: boolean;
		onconfirm: () => void;
		oncancel: () => void;
	};

	let { namespace, name, desired, context, busy, onconfirm, oncancel }: Props = $props();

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
		All {desired}
		{desired === 1 ? 'pod is' : 'pods are'} replaced with new ones running the same image. This does not
		change the revision.
	</p>

	{#snippet footer()}
		<Button size="lg" onclick={oncancel} disabled={busy}>Cancel</Button>
		<Button variant="primary" {tone} size="lg" onclick={onconfirm} disabled={busy}>
			{busy ? 'Restarting…' : 'Restart'}
		</Button>
	{/snippet}
</Modal>

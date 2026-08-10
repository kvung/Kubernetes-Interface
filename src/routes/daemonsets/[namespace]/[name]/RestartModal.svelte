<script lang="ts">
	import Alert from '$components/Alert';
	import Button from '$components/Button';
	import Modal from '$components/Modal';
	import type { ContextRef } from '$lib/types';

	type Props = {
		namespace: string;
		name: string;
		desired: number;
		maxUnavailable: string | null;
		hostNetwork: boolean;
		context: ContextRef | undefined;
		busy: boolean;
		onconfirm: () => void;
		oncancel: () => void;
	};

	let {
		namespace,
		name,
		desired,
		maxUnavailable,
		hostNetwork,
		context,
		busy,
		onconfirm,
		oncancel
	}: Props = $props();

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
		The pod on each of the {desired} matching {desired === 1 ? 'node' : 'nodes'} is replaced, at most
		{maxUnavailable ?? '1'} at a time.
	</p>

	{#if hostNetwork}
		<div class="mt-3">
			<Alert tone="amber">
				This daemon set uses the host network. Restarting briefly interrupts whatever it provides on
				each node - for networking or storage agents that can affect workloads running there.
			</Alert>
		</div>
	{/if}

	{#snippet footer()}
		<Button size="lg" onclick={oncancel} disabled={busy}>Cancel</Button>
		<Button variant="primary" {tone} size="lg" onclick={onconfirm} disabled={busy}>
			{busy ? 'Restarting…' : 'Restart'}
		</Button>
	{/snippet}
</Modal>

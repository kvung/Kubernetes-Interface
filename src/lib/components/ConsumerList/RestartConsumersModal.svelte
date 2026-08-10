<script lang="ts">
	import Button from '$components/Button';
	import Modal from '$components/Modal';
	import type { Consumer, ContextRef } from '$lib/types';

	type Props = {
		targets: Consumer[];
		namespace: string;
		context: ContextRef | undefined;
		onconfirm: () => void;
		oncancel: () => void;
	};

	let { targets, namespace, context, onconfirm, oncancel }: Props = $props();

	const tone = $derived(context?.protected ? ('danger' as const) : ('neutral' as const));

	const idOf = (c: { kind: string; name: string }) => `${c.kind}/${c.name}`;
</script>

<Modal
	title={targets.length === 1
		? `Restart ${targets[0].name}?`
		: `Restart ${targets.length} workloads?`}
	onclose={oncancel}
>
	{#snippet subtitle()}
		This triggers a rolling restart in <span class="font-mono">{namespace}</span> on
		<span class="font-semibold {context?.protected ? 'text-danger' : ''}">
			{context?.env ?? 'the current cluster'}
		</span>. Pods will be replaced with new ones that pick up the current secret values.
	{/snippet}

	<ul class="space-y-1">
		{#each targets as target (idOf(target))}
			<li class="font-mono text-xs text-ink-muted">
				{target.kind}/{target.name}
			</li>
		{/each}
	</ul>

	{#snippet footer()}
		<Button size="lg" onclick={oncancel}>Cancel</Button>
		<Button variant="primary" {tone} size="lg" onclick={onconfirm}>Restart</Button>
	{/snippet}
</Modal>

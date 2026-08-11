<script lang="ts">
	import { rolloutStatus } from '$remote';
	import type { RolloutState, WorkloadKind } from '$lib/types';

	type Props = {
		kind: WorkloadKind;
		namespace: string;
		name: string;
		watching: boolean;
	};

	let { kind, namespace, name, watching }: Props = $props();

	const status = $derived(rolloutStatus({ kind, namespace, name }));
	const state = $derived(status.current as RolloutState | undefined);

	$effect(() => {
		if (!watching || state?.rolling === false) return;

		const timer = setInterval(() => status.refresh(), 2000);
		return () => clearInterval(timer);
	});
</script>

{#if state}
	<span
		class="inline-flex items-center gap-1.5 text-xs {state.rolling
			? 'text-accent'
			: 'text-ink-subtle'}"
	>
		{#if state.rolling}
			<span class="inline-block size-1.5 animate-pulse rounded-full bg-accent" aria-hidden="true"
			></span>
		{/if}
		{state.message}
	</span>
{/if}

<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { listContexts, setContext } from '$remote';
	import type { ContextList } from '$lib/types';

	let { contexts, activeId }: ContextList = $props();
	let switching = $state(false);
	let failure = $state<string | null>(null);

	async function choose(id: string) {
		if (id === activeId || switching) return;

		switching = true;
		failure = null;
		try {
			await setContext(id).updates(listContexts());
			await invalidateAll();
		} catch (err) {
			failure = err instanceof Error ? err.message : 'Could not switch environment.';
		} finally {
			switching = false;
		}
	}
</script>

<div class="flex items-center gap-3">
	<div
		class="rounded-control border-line-strong bg-surface flex border p-0.5"
		role="group"
		aria-label="Environment"
	>
		{#each contexts as context (context.id)}
			{@const isActive = context.id === activeId}
			<button
				type="button"
				disabled={switching}
				onclick={() => choose(context.id)}
				aria-current={isActive ? 'true' : undefined}
				title="{context.context} - {context.server}"
				class="rounded-md px-3 py-1 text-sm font-semibold transition disabled:opacity-50
					{isActive && context.protected
					? 'bg-danger-solid text-white'
					: isActive
						? 'bg-ink text-canvas'
						: 'text-ink-muted hover:bg-surface-muted'}"
			>
				{context.env}
			</button>
		{/each}
	</div>

	{#if failure}
		<span class="text-danger text-xs font-medium">{failure}</span>
	{/if}
</div>

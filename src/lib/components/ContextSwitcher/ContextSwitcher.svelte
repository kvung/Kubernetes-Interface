<script lang="ts">
	import { setContext } from '$remote';
	import type { ContextList } from '$lib/types';

	let { contexts, activeId }: ContextList = $props();
	let switching = $state(false);
	let failure = $state<string | null>(null);

	async function choose(id: string) {
		if (id === activeId || switching) return;

		switching = true;
		failure = null;
		try {
			await setContext(id);
			location.reload();
		} catch (err) {
			failure = err instanceof Error ? err.message : 'Could not switch environment.';
			switching = false;
		}
	}
</script>

<div class="flex items-center gap-3">
	<div
		class="flex rounded-control border border-line-strong bg-surface p-0.5"
		role="group"
		aria-label="Environment"
		aria-busy={switching ? 'true' : undefined}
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

	{#if switching}
		<span class="text-xs font-medium text-ink-subtle">Switching…</span>
	{:else if failure}
		<span class="text-xs font-medium text-danger">{failure}</span>
	{/if}
</div>

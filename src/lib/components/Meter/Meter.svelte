<script lang="ts">
	type Props = {
		value: number;
		max: number;
		label?: string;
		unavailable?: boolean;
	};

	let { value, max, label, unavailable = false }: Props = $props();

	const pct = $derived(max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0);
	const tone = $derived(
		pct >= 90 ? 'bg-danger-solid' : pct >= 75 ? 'bg-amber-500' : 'bg-accent-solid'
	);
</script>

{#if unavailable}
	<span class="text-ink-subtle text-xs">-</span>
{:else}
	<div class="flex items-center gap-2">
		<div class="bg-surface-muted h-1.5 w-16 shrink-0 overflow-hidden rounded-full">
			<div class="h-full rounded-full {tone}" style="width: {pct}%"></div>
		</div>
		<span class="text-xs tabular-nums">{pct}%</span>
		{#if label}
			<span class="text-ink-subtle text-xs">{label}</span>
		{/if}
	</div>
{/if}

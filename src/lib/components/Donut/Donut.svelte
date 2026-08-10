<script lang="ts">
	type Props = {
		value: number;
		max: number;
		label: string;
		caption?: string;
		size?: number;
	};

	let { value, max, label, caption, size = 96 }: Props = $props();

	const fraction = $derived(max > 0 ? Math.min(1, value / max) : 0);
	const pct = $derived(Math.round(fraction * 100));

	const radius = $derived((size - 12) / 2);
	const circumference = $derived(2 * Math.PI * radius);
	const dash = $derived(circumference * fraction);

	const stroke = $derived(
		pct >= 90 ? 'var(--k-danger)' : pct >= 75 ? '#d97706' : 'var(--k-accent)'
	);
</script>

<div class="flex items-center gap-3">
	<svg
		width={size}
		height={size}
		viewBox="0 0 {size} {size}"
		role="img"
		aria-label="{label}: {pct}%"
	>
		<circle
			cx={size / 2}
			cy={size / 2}
			r={radius}
			fill="none"
			stroke="var(--k-line)"
			stroke-width="8"
		/>
		<circle
			cx={size / 2}
			cy={size / 2}
			r={radius}
			fill="none"
			{stroke}
			stroke-width="8"
			stroke-linecap="round"
			stroke-dasharray="{dash} {circumference}"
			transform="rotate(-90 {size / 2} {size / 2})"
		/>
		<text
			x="50%"
			y="50%"
			text-anchor="middle"
			dominant-baseline="central"
			class="fill-ink text-sm font-semibold"
			style="font-size: 0.95rem"
		>
			{pct}%
		</text>
	</svg>

	<div class="min-w-0">
		<div class="text-ink text-sm font-medium">{label}</div>
		{#if caption}
			<div class="text-ink-subtle text-xs">{caption}</div>
		{/if}
	</div>
</div>

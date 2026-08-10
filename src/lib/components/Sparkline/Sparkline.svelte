<script lang="ts">
	import { formatCpu, formatMemory, formatRate } from '$utils';
	import type { MetricSeries } from '$lib/types';

	type Props = {
		series: MetricSeries;
		width?: number;
		height?: number;
	};

	let { series, width = 260, height = 56 }: Props = $props();

	const COLORS = ['var(--k-chart-1)', 'var(--k-chart-2)'];

	let hovered = $state<number | null>(null);
	let chart = $state<HTMLDivElement>();

	const format = $derived((value: number) => {
		if (series.unit === 'millicores') return formatCpu(value);
		if (series.unit === 'bytesPerSecond') return formatRate(value);
		return formatMemory(value);
	});

	const unitLabel = $derived(
		series.unit === 'millicores'
			? 'millicores'
			: series.unit === 'bytesPerSecond'
				? 'per second'
				: 'bytes'
	);

	const length = $derived(Math.max(0, ...series.lines.map((l) => l.points.length)));
	const max = $derived(Math.max(0, ...series.lines.flatMap((l) => l.points.map((p) => p.value))));
	const top = $derived(max > 0 ? max : 1);

	const index = $derived(hovered !== null ? Math.min(hovered, length - 1) : length - 1);

	const stampAt = $derived.by(() => {
		const line = series.lines.find((l) => l.points[index]);
		return line?.points[index]?.at ?? null;
	});

	function yFor(value: number) {
		return height - (value / top) * (height - 4) - 2;
	}

	function pathFor(points: MetricSeries['lines'][number]['points']) {
		if (points.length < 2) return '';
		const scaleX = width / (points.length - 1);
		return points
			.map((p, i) => `${i === 0 ? 'M' : 'L'}${(i * scaleX).toFixed(1)},${yFor(p.value).toFixed(1)}`)
			.join(' ');
	}

	const hasData = $derived(length >= 2);

	const leftPercent = $derived(length > 1 ? (index / (length - 1)) * 100 : 0);

	function track(event: PointerEvent) {
		if (!chart || length === 0) return;

		const rect = chart.getBoundingClientRect();
		if (rect.width === 0) return;

		const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
		hovered = Math.round(ratio * (length - 1));
	}

	const stamp = $derived((date: Date) =>
		date.toLocaleString(undefined, {
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		})
	);
</script>

<div>
	<div class="flex items-baseline justify-between gap-2">
		<span class="text-ink-subtle text-xs">
			{series.label}
			<span class="opacity-70">({unitLabel})</span>
		</span>

		<div class="flex items-baseline gap-3">
			{#each series.lines as line, i (line.name)}
				{@const point = line.points[index]}
				<span class="flex items-baseline gap-1.5">
					{#if series.lines.length > 1}
						<span
							class="inline-block size-1.5 rounded-full"
							style="background: {COLORS[i % COLORS.length]}"
							aria-hidden="true"
						></span>
						<span class="text-ink-subtle text-[11px]">{line.name}</span>
					{/if}
					<span class="text-ink font-mono text-sm font-semibold">
						{point ? format(point.value) : '-'}
					</span>
				</span>
			{/each}
		</div>
	</div>

	{#if hasData}
		<div
			bind:this={chart}
			class="relative mt-1 cursor-crosshair"
			onpointermove={track}
			onpointerleave={() => (hovered = null)}
			role="img"
			aria-label="{series.label} over time"
		>
			<svg
				{width}
				{height}
				viewBox="0 0 {width} {height}"
				class="block w-full"
				preserveAspectRatio="none"
				aria-hidden="true"
			>
				{#each series.lines as line, i (line.name)}
					{@const d = pathFor(line.points)}
					{#if d}
						{#if series.lines.length === 1}
							<path
								d="{d} L{width},{height} L0,{height} Z"
								fill={COLORS[0]}
								opacity="0.12"
							/>
						{/if}
						<path
							{d}
							fill="none"
							stroke={COLORS[i % COLORS.length]}
							stroke-width="1.5"
							vector-effect="non-scaling-stroke"
						/>
					{/if}
				{/each}
			</svg>

			{#if hovered !== null}
				<div
					class="bg-line pointer-events-none absolute inset-y-0 w-px"
					style="left: {leftPercent}%"
				></div>

				{#each series.lines as line, i (line.name)}
					{@const point = line.points[index]}
					{#if point}
						<div
							class="pointer-events-none absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[var(--k-surface)]"
							style="left: {leftPercent}%; top: {(yFor(point.value) / height) *
								100}%; background: {COLORS[i % COLORS.length]}"
						></div>
					{/if}
				{/each}

				<div
					class="panel pointer-events-none absolute -top-1 z-10 -translate-x-1/2 -translate-y-full px-2 py-1 whitespace-nowrap shadow-sm"
					style="left: clamp(3.5rem, {leftPercent}%, calc(100% - 3.5rem))"
				>
					{#each series.lines as line, i (line.name)}
						{@const point = line.points[index]}
						<div class="flex items-baseline gap-2">
							{#if series.lines.length > 1}
								<span
									class="inline-block size-1.5 rounded-full"
									style="background: {COLORS[i % COLORS.length]}"
									aria-hidden="true"
								></span>
								<span class="text-ink-subtle text-[11px]">{line.name}</span>
							{/if}
							<span class="text-ink ml-auto font-mono text-xs font-semibold">
								{point ? format(point.value) : '-'}
							</span>
						</div>
					{/each}
					{#if stampAt}
						<div class="text-ink-subtle mt-0.5 text-[11px]">{stamp(stampAt)}</div>
					{/if}
				</div>
			{/if}
		</div>

		<div class="text-ink-subtle mt-0.5 flex justify-between text-[11px]">
			<span>peak {format(max)}</span>
			<span>{length} points</span>
		</div>
	{:else}
		<p class="text-ink-subtle mt-2 text-xs">No data</p>
	{/if}
</div>

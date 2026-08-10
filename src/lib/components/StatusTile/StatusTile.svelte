<script lang="ts">
	import type { StatusTone } from '$lib/types';

	type Props = {
		label: string;
		count: number;
		tone: StatusTone;
		selected: boolean;
		onclick: () => void;
	};

	let { label, count, tone, selected, onclick }: Props = $props();

	const ACCENT = {
		ok: 'text-ok',
		warn: 'text-amber-600 dark:text-amber-400',
		error: 'text-danger',
		neutral: 'text-ink-muted'
	};
</script>

<button
	type="button"
	{onclick}
	aria-pressed={selected}
	class="panel hover:border-accent px-4 py-3 text-left transition
		{selected ? 'border-accent ring-accent/40 ring-1' : ''}
		{count === 0 ? 'opacity-50' : ''}"
>
	<div class="text-2xl font-semibold tabular-nums {ACCENT[tone]}">{count}</div>
	<div class="text-ink-subtle text-xs">{label}</div>
</button>

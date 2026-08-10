<script lang="ts">
	import type { StatusTone } from '$lib/types';

	type Props = {
		label: string;
		count: number;
		tone: StatusTone;
	};

	let { label, count, tone }: Props = $props();

	const ACCENT = {
		ok: 'text-ok',
		warn: 'text-amber-600 dark:text-amber-400',
		error: 'text-danger',
		neutral: 'text-ink-muted'
	};
</script>

<div class="panel px-4 py-3 {count === 0 ? 'opacity-50' : ''}">
	<div class="text-2xl font-semibold tabular-nums {ACCENT[tone]}">{count}</div>
	<div class="text-ink-subtle text-xs">{label}</div>
</div>

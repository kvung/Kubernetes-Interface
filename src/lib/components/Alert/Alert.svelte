<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		tone?: 'red' | 'amber';
		flush?: boolean;
		title?: string;
		children: Snippet;
	};

	let { tone = 'red', flush = false, title, children }: Props = $props();

	const TONE = {
		red: {
			box: 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40',
			text: 'text-red-800 dark:text-red-200',
			title: 'text-red-900 dark:text-red-100'
		},
		amber: {
			box: 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40',
			text: 'text-amber-900 dark:text-amber-100',
			title: 'text-amber-900 dark:text-amber-50'
		}
	};

	const palette = $derived(TONE[tone]);
</script>

<div
	role="alert"
	class="{palette.box} {palette.text} {flush
		? 'border-b px-4 py-2 text-xs font-medium'
		: 'rounded-control border px-4 py-3 text-sm'}"
>
	{#if title}
		<p class="font-semibold {palette.title}">{title}</p>
	{/if}
	{@render children()}
</div>

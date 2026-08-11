<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		tone?: 'neutral' | 'amber' | 'green' | 'red' | 'blue';
		caps?: boolean;
		title?: string;
		children: Snippet;
	};

	let { tone = 'neutral', caps = false, title, children }: Props = $props();

	const TONE = {
		neutral: 'bg-surface-muted text-ink-muted',
		amber: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
		green: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-200',
		red: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200',
		blue: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200'
	};
</script>

<span
	{title}
	class="rounded px-1.5 py-0.5 text-badge font-semibold {TONE[tone]} {caps ? 'uppercase' : ''}"
>
	{@render children()}
</span>

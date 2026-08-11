<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		variant?: 'dashed' | 'plain';
		compact?: boolean;
		children: Snippet;
	};

	let { variant = 'dashed', compact = false, children }: Props = $props();
</script>

<p
	class="text-center text-sm text-ink-subtle {variant === 'dashed'
		? `rounded-panel border border-dashed border-line-strong ${compact ? 'p-6' : 'p-8'}`
		: 'px-4 py-6'}"
>
	{@render children()}
</p>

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
	class="text-ink-subtle text-center text-sm {variant === 'dashed'
		? `rounded-panel border-line-strong border border-dashed ${compact ? 'p-6' : 'p-8'}`
		: 'px-4 py-6'}"
>
	{@render children()}
</p>

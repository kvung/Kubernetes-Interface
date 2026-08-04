<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		header?: Snippet;
		class?: string;
		children: Snippet;
	};

	let { header, class: extra = '', children }: Props = $props();
</script>

<section class="panel {extra}">
	{#if header}
		<header
			class="border-line flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
		>
			{@render header()}
		</header>
	{/if}

	{@render children()}
</section>

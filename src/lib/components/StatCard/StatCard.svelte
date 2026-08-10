<script lang="ts">
	import type { Component } from 'svelte';

	type Props = {
		label: string;
		value: string;
		detail?: string;
		href?: string;
		icon?: Component;
	};

	let { label, value, detail, href, icon: Icon }: Props = $props();
</script>

<svelte:element
	this={href ? 'a' : 'div'}
	href={href ?? undefined}
	class="panel block px-4 py-3 {href ? 'hover:border-accent transition' : ''}"
>
	<div class="flex items-center justify-between gap-2">
		<span class="text-ink-subtle text-xs font-semibold tracking-wider uppercase">{label}</span>
		{#if Icon}
			<Icon size={15} class="text-ink-subtle" aria-hidden="true" />
		{/if}
	</div>

	<div class="text-ink mt-1.5 text-2xl font-semibold tabular-nums">{value}</div>

	{#if detail}
		<div class="text-ink-muted mt-0.5 text-xs">{detail}</div>
	{/if}
</svelte:element>

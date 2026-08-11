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
	class="panel block px-4 py-3 {href ? 'transition hover:border-accent' : ''}"
>
	<div class="flex items-center justify-between gap-2">
		<span class="text-xs font-semibold tracking-wider text-ink-subtle uppercase">{label}</span>
		{#if Icon}
			<Icon size={15} class="text-ink-subtle" aria-hidden="true" />
		{/if}
	</div>

	<div class="mt-1.5 text-2xl font-semibold text-ink tabular-nums">{value}</div>

	{#if detail}
		<div class="mt-0.5 text-xs text-ink-muted">{detail}</div>
	{/if}
</svelte:element>

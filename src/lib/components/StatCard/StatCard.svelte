<script lang="ts">
	import type { Component } from 'svelte';
	import type { StatusTone } from '$lib/types';

	type Props = {
		label: string;
		value: string;
		detail?: string;
		tone?: StatusTone;
		href?: string;
		icon?: Component;
	};

	let { label, value, detail, tone = 'neutral', href, icon: Icon }: Props = $props();

	const ACCENT = {
		ok: 'text-ok',
		warn: 'text-amber-600 dark:text-amber-400',
		error: 'text-danger',
		neutral: 'text-ink'
	};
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

	<div class="mt-1.5 text-2xl font-semibold tabular-nums {ACCENT[tone]}">{value}</div>

	{#if detail}
		<div class="text-ink-muted mt-0.5 text-xs">{detail}</div>
	{/if}
</svelte:element>

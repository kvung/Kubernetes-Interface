<script lang="ts">
	import type { Crumb } from './types';

	type Props = {
		root: Crumb;
		crumbs: Crumb[];
		class?: string;
	};

	let { root, crumbs, class: extra = 'mb-4' }: Props = $props();
</script>

{#if crumbs.length > 0}
	<nav class="flex flex-wrap items-center gap-2 text-sm {extra}" aria-label="Breadcrumb">
		<a href={root.href} class="text-ink-muted hover:text-accent">{root.label}</a>

		{#each crumbs as crumb, i (crumb.href)}
			<span class="text-ink-subtle" aria-hidden="true">/</span>
			{#if i === crumbs.length - 1}
				<span
					class="font-medium text-ink {crumb.mono === false ? '' : 'font-mono'}"
					aria-current="page"
				>
					{crumb.label}
				</span>
			{:else}
				<a
					href={crumb.href}
					class="text-ink-muted hover:text-accent {crumb.mono === false ? '' : 'font-mono'}"
				>
					{crumb.label}
				</a>
			{/if}
		{/each}
	</nav>
{/if}

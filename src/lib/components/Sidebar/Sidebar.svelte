<script lang="ts">
	import { page } from '$app/state';
	import { NAV_SECTIONS, isActive } from '$lib/navigation';

	type Props = {
		onnavigate?: () => void;
	};

	let { onnavigate }: Props = $props();
</script>

<nav class="flex h-full flex-col gap-6 p-4" aria-label="Main">
	{#each NAV_SECTIONS as section (section.title)}
		<div>
			<h2
				class="px-2 pb-1.5 text-xs font-semibold tracking-wider text-ink-subtle uppercase"
				id="nav-{section.title.toLowerCase()}"
			>
				{section.title}
			</h2>

			<ul class="space-y-0.5" aria-labelledby="nav-{section.title.toLowerCase()}">
				{#each section.items as item (item.href)}
					{@const active = isActive(page.url.pathname, item)}
					<li>
						<a
							href={item.href}
							onclick={onnavigate}
							aria-current={active ? 'page' : undefined}
							class="flex items-center gap-2.5 rounded-control px-2 py-1.5 text-sm transition
								{active
								? 'bg-surface-muted font-semibold text-ink'
								: 'text-ink-muted hover:bg-surface-muted hover:text-ink'}"
						>
							<item.icon size={16} aria-hidden="true" />
							{item.label}
						</a>
					</li>
				{/each}
			</ul>
		</div>
	{/each}
</nav>

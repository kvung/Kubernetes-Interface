<script lang="ts">
	import { Check, ChevronsUpDown, Search } from '$icons';
	import type { FilterOption } from './types';

	type Props = {
		label: string;
		options: FilterOption[];
		value: string;
		allLabel?: string;
		searchPlaceholder?: string;
		width?: string;
	};

	let {
		label,
		options,
		value = $bindable(),
		allLabel = 'All',
		searchPlaceholder = 'Search…',
		width = 'w-56'
	}: Props = $props();

	let open = $state(false);
	let query = $state('');
	let activeIndex = $state(0);
	let container = $state<HTMLDivElement>();
	let input = $state<HTMLInputElement>();
	let list = $state<HTMLUListElement>();

	const items = $derived<FilterOption[]>([{ value: '', label: allLabel }, ...options]);

	const filtered = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return items;
		return items.filter((o) => o.label.toLowerCase().includes(q));
	});

	const active = $derived(Math.min(activeIndex, Math.max(0, filtered.length - 1)));
	const selected = $derived(items.find((o) => o.value === value));

	$effect(() => {
		if (open) input?.focus();
	});

	$effect(() => {
		if (!open) return;
		list?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
	});

	function toggle() {
		open = !open;
		if (open) {
			query = '';
			activeIndex = Math.max(
				0,
				filtered.findIndex((o) => o.value === value)
			);
		}
	}

	function choose(option: FilterOption) {
		value = option.value;
		open = false;
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			open = false;
			return;
		}
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			activeIndex = Math.min(active + 1, filtered.length - 1);
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			activeIndex = Math.max(active - 1, 0);
		} else if (event.key === 'Enter') {
			event.preventDefault();
			const option = filtered[active];
			if (option) choose(option);
		} else if (event.key === 'Tab') {
			open = false;
		}
	}
</script>

<svelte:document
	onclick={(event) => {
		if (open && container && !container.contains(event.target as Node)) open = false;
	}}
/>

<div class="relative {width}" bind:this={container}>
	<button
		type="button"
		onclick={toggle}
		aria-haspopup="listbox"
		aria-expanded={open}
		class="field flex w-full items-center justify-between gap-3 rounded-control pr-2.5 text-left"
	>
		<span class="min-w-0 truncate">
			<span class="text-ink-subtle">{label}:</span>
			<span class={value ? 'font-medium' : 'text-ink-muted'}>
				{selected?.label ?? allLabel}
			</span>
		</span>
		<ChevronsUpDown size={14} class="shrink-0 text-ink-subtle" aria-hidden="true" />
	</button>

	{#if open}
		<div
			class="panel absolute z-20 mt-1 w-full overflow-hidden shadow-lg"
			role="presentation"
			{onkeydown}
		>
			<div class="flex items-center gap-2 border-b border-line px-2.5 py-1.5">
				<Search size={14} class="shrink-0 text-ink-subtle" aria-hidden="true" />
				<input
					bind:this={input}
					bind:value={query}
					oninput={() => (activeIndex = 0)}
					placeholder={searchPlaceholder}
					aria-label="Search {label.toLowerCase()}"
					autocomplete="off"
					spellcheck="false"
					class="w-full bg-transparent text-sm text-ink outline-none"
				/>
			</div>

			{#if filtered.length === 0}
				<p class="px-3 py-4 text-center text-xs text-ink-subtle">No match for "{query}"</p>
			{:else}
				<ul
					bind:this={list}
					role="listbox"
					aria-label={label}
					class="max-h-64 overflow-y-auto py-1"
				>
					{#each filtered as option, i (option.value)}
						{@const isSelected = option.value === value}
						<li>
							<button
								type="button"
								role="option"
								aria-selected={isSelected}
								data-active={i === active}
								onclick={() => choose(option)}
								onmousemove={() => (activeIndex = i)}
								class="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm
									{i === active ? 'bg-surface-muted' : ''}
									{isSelected ? 'font-medium text-ink' : 'text-ink-muted'}"
							>
								<span class="w-4 shrink-0">
									{#if isSelected}
										<Check size={14} aria-hidden="true" />
									{/if}
								</span>
								<span class="min-w-0 flex-1 truncate font-mono">{option.label}</span>
								{#if option.count !== undefined}
									<span class="shrink-0 text-xs text-ink-subtle tabular-nums">{option.count}</span>
								{/if}
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
</div>

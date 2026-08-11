<script lang="ts" generics="Row">
	import { untrack, type Snippet } from 'svelte';
	import EmptyState from '$components/EmptyState';
	import SearchInput from '$components/SearchInput';
	import Select from '$components/Select';
	import {
		ArrowUpDown,
		ChevronDown,
		ChevronLeft,
		ChevronRight,
		ChevronUp,
		ChevronsLeft,
		ChevronsRight
	} from '$icons';
	import type { SortDirection, SortValue, TableColumn } from './types';

	type Props = {
		columns: TableColumn<Row>[];
		rows: Row[];
		rowKey: (row: Row) => string;
		row: Snippet<[Row]>;
		empty?: Snippet;
		toolbar?: Snippet;
		actions?: Snippet;
		noun?: string;
		search?: (row: Row) => string;
		searchPlaceholder?: string;
		defaultSort?: { key: string; direction?: SortDirection };
		pageSize?: number;
		pageSizeOptions?: number[];
	};

	let {
		columns,
		rows,
		rowKey,
		row,
		empty,
		toolbar,
		actions,
		noun = 'rows',
		search,
		searchPlaceholder,
		defaultSort,
		pageSize = 25,
		pageSizeOptions = [10, 25, 50, 100]
	}: Props = $props();

	let query = $state('');

	let sortKey = $state(untrack(() => defaultSort?.key ?? ''));
	let sortDirection = $state<SortDirection>(untrack(() => defaultSort?.direction ?? 'asc'));
	let size = $state(untrack(() => pageSize));
	let requestedPage = $state(1);

	const sizeOptions = $derived([...new Set([...pageSizeOptions, size])].sort((a, b) => a - b));

	const sortColumn = $derived(columns.find((c) => c.key === sortKey && c.sortValue));

	function compare(a: SortValue, b: SortValue): number {
		if (typeof a === 'number' && typeof b === 'number') return a - b;
		if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
		if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
		return String(a).localeCompare(String(b), undefined, { numeric: true });
	}

	const matched = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!search || !q) return rows;
		return rows.filter((r) => search(r).toLowerCase().includes(q));
	});

	const sorted = $derived.by(() => {
		const column = sortColumn;
		if (!column?.sortValue) return matched;

		const direction = sortDirection === 'asc' ? 1 : -1;

		return [...matched].sort((a, b) => {
			const left = column.sortValue!(a);
			const right = column.sortValue!(b);

			const leftMissing = left === null || left === undefined;
			const rightMissing = right === null || right === undefined;
			if (leftMissing && rightMissing) return 0;
			if (leftMissing) return 1;
			if (rightMissing) return -1;

			return direction * compare(left, right);
		});
	});

	const paginated = $derived(size > 0);
	const totalPages = $derived(paginated ? Math.max(1, Math.ceil(sorted.length / size)) : 1);
	const page = $derived(Math.min(requestedPage, totalPages));
	const visible = $derived(paginated ? sorted.slice((page - 1) * size, page * size) : sorted);

	const firstRow = $derived(sorted.length === 0 ? 0 : (page - 1) * size + 1);
	const lastRow = $derived(paginated ? Math.min(page * size, sorted.length) : sorted.length);

	function toggleSort(column: TableColumn<Row>) {
		if (!column.sortValue) return;

		if (sortKey === column.key) {
			sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
		} else {
			sortKey = column.key;
			sortDirection = 'asc';
		}
		requestedPage = 1;
	}

	function ariaSort(column: TableColumn<Row>) {
		if (!column.sortValue) return undefined;
		if (sortKey !== column.key) return 'none' as const;
		return sortDirection === 'asc' ? ('ascending' as const) : ('descending' as const);
	}
</script>

{#if search || toolbar || actions}
	<div class="mb-3 flex flex-wrap items-center gap-2">
		{#if search}
			<SearchInput
				bind:value={query}
				oninput={() => (requestedPage = 1)}
				placeholder={searchPlaceholder ?? `Filter ${noun}…`}
				label="Filter {noun}"
			/>
		{/if}

		{@render toolbar?.()}

		{#if actions}
			<div class="ml-auto flex flex-wrap items-center gap-3">{@render actions()}</div>
		{/if}
	</div>
{/if}

{#if rows.length === 0}
	{#if empty}
		{@render empty()}
	{:else}
		<EmptyState>No {noun} to show.</EmptyState>
	{/if}
{:else if sorted.length === 0}
	<EmptyState>No {noun} match "{query}".</EmptyState>
{:else}
	<div class="panel overflow-x-auto">
		<table class="w-full text-sm">
			<thead class="border-b border-line text-xs text-ink-subtle">
				<tr>
					{#each columns as column (column.key)}
						<th
							scope="col"
							aria-sort={ariaSort(column)}
							class="font-medium {column.align === 'right'
								? 'text-right'
								: 'text-left'} {column.class ?? ''}"
						>
							{#if column.sortValue}
								<button
									type="button"
									onclick={() => toggleSort(column)}
									title={column.title}
									class="flex w-full items-center gap-1 px-4 py-2 transition hover:text-ink
										{column.align === 'right' ? 'justify-end' : ''}
										{sortKey === column.key ? 'font-semibold text-ink' : ''}"
								>
									{column.label}
									{#if sortKey !== column.key}
										<ArrowUpDown size={12} class="opacity-40" aria-hidden="true" />
									{:else if sortDirection === 'asc'}
										<ChevronUp size={12} aria-hidden="true" />
									{:else}
										<ChevronDown size={12} aria-hidden="true" />
									{/if}
								</button>
							{:else}
								<span class="block px-4 py-2" title={column.title}>{column.label}</span>
							{/if}
						</th>
					{/each}
				</tr>
			</thead>

			<tbody class="divide-y divide-line">
				{#each visible as item (rowKey(item))}
					<tr class="transition hover:bg-surface-muted">
						{@render row(item)}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<div class="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-ink-subtle">
		<span>
			Showing {firstRow}–{lastRow} of {sorted.length}
			{noun}
		</span>

		{#if paginated && totalPages > 1}
			<div class="flex items-center gap-1">
				<button
					type="button"
					onclick={() => (requestedPage = 1)}
					disabled={page === 1}
					aria-label="First page"
					class="rounded p-1 transition hover:bg-surface-muted hover:text-ink disabled:opacity-30"
				>
					<ChevronsLeft size={16} aria-hidden="true" />
				</button>
				<button
					type="button"
					onclick={() => (requestedPage = page - 1)}
					disabled={page === 1}
					aria-label="Previous page"
					class="rounded p-1 transition hover:bg-surface-muted hover:text-ink disabled:opacity-30"
				>
					<ChevronLeft size={16} aria-hidden="true" />
				</button>

				<span class="px-2 tabular-nums" aria-live="polite">Page {page} of {totalPages}</span>

				<button
					type="button"
					onclick={() => (requestedPage = page + 1)}
					disabled={page === totalPages}
					aria-label="Next page"
					class="rounded p-1 transition hover:bg-surface-muted hover:text-ink disabled:opacity-30"
				>
					<ChevronRight size={16} aria-hidden="true" />
				</button>
				<button
					type="button"
					onclick={() => (requestedPage = totalPages)}
					disabled={page === totalPages}
					aria-label="Last page"
					class="rounded p-1 transition hover:bg-surface-muted hover:text-ink disabled:opacity-30"
				>
					<ChevronsRight size={16} aria-hidden="true" />
				</button>
			</div>
		{/if}

		{#if paginated}
			<label class="flex items-center gap-1.5">
				Rows
				<Select
					bind:value={size}
					onchange={() => (requestedPage = 1)}
					label="Rows per page"
					options={sizeOptions.map((option) => ({ value: option, label: String(option) }))}
				/>
			</label>
		{/if}
	</div>
{/if}

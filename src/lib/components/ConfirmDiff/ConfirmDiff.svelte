<script lang="ts">
	import Alert from '$components/Alert';
	import Badge from '$components/Badge';
	import Button from '$components/Button';
	import Modal from '$components/Modal';
	import { Eye, EyeOff } from '$icons';
	import { MASK, createReveal, formatBytes } from '$utils';
	import type { Change } from '$utils';
	import type { ContextRef, SecretEntry } from '$lib/types';

	type Props = {
		changes: Change[];
		namespace: string;
		name: string;
		context: ContextRef | undefined;
		saving: boolean;
		onconfirm: () => void;
		oncancel: () => void;
	};

	let { changes, namespace, name, context, saving, onconfirm, oncancel }: Props = $props();

	const reveal = createReveal();

	const tone = $derived(context?.protected ? ('danger' as const) : ('neutral' as const));

	const counts = $derived({
		added: changes.filter((c) => c.kind === 'added').length,
		changed: changes.filter((c) => c.kind === 'changed').length,
		removed: changes.filter((c) => c.kind === 'removed').length
	});

	const BADGE_TONE = { added: 'green', removed: 'red', changed: 'amber' } as const;

	function display(entry: SecretEntry, key: string) {
		if (entry.kind === 'binary') return `‹binary, ${formatBytes(entry.bytes)}›`;
		return reveal.has(key) ? entry.value : MASK;
	}
</script>

<Modal
	title="Apply these changes?"
	width="w-[min(46rem,92vw)]"
	dismissible={!saving}
	onclose={oncancel}
>
	{#snippet subtitle()}
		Writing <span class="font-mono">{name}</span> in
		<span class="font-mono">{namespace}</span>
		on
		<span class="font-semibold {context?.protected ? 'text-danger' : ''}">
			{context?.env ?? 'the current cluster'}
		</span>.
	{/snippet}

	{#snippet notice()}
		{#if context?.protected}
			<Alert flush>This is a protected environment.</Alert>
		{/if}
	{/snippet}

	<p class="mb-3 text-xs font-medium text-ink-subtle">
		{counts.added} added · {counts.changed} changed · {counts.removed} removed
	</p>

	<ul class="space-y-3">
		{#each changes as change (change.key)}
			{@const shown = reveal.has(change.key)}
			<li class="rounded-control border border-line p-3">
				<div class="flex items-center justify-between gap-2">
					<div class="flex items-center gap-2">
						<Badge tone={BADGE_TONE[change.kind]} caps>{change.kind}</Badge>
						<span class="font-mono text-sm font-medium">{change.key}</span>
					</div>
					<button
						type="button"
						onclick={() => reveal.toggle(change.key)}
						title={shown ? 'Hide value' : 'Reveal value'}
						aria-label="{shown ? 'Hide' : 'Reveal'} value for {change.key}"
						aria-pressed={shown}
						class="rounded p-1 text-ink-subtle transition hover:bg-surface-muted hover:text-ink"
					>
						{#if shown}
							<EyeOff size={16} aria-hidden="true" />
						{:else}
							<Eye size={16} aria-hidden="true" />
						{/if}
					</button>
				</div>

				<div class="mt-2 space-y-1 font-mono text-xs">
					{#if change.kind !== 'added'}
						<div class="flex gap-2">
							<span class="shrink-0 text-danger">−</span>
							<span class="break-all whitespace-pre-wrap text-ink-muted">
								{display(change.before, change.key)}
							</span>
						</div>
					{/if}
					{#if change.kind !== 'removed'}
						<div class="flex gap-2">
							<span class="shrink-0 text-ok">+</span>
							<span class="break-all whitespace-pre-wrap">
								{display(change.after, change.key)}
							</span>
						</div>
					{/if}
				</div>
			</li>
		{/each}
	</ul>

	{#snippet footer()}
		<Button size="lg" onclick={oncancel} disabled={saving}>Cancel</Button>
		<Button variant="primary" {tone} size="lg" onclick={onconfirm} disabled={saving}>
			{saving ? 'Applying…' : 'Apply changes'}
		</Button>
	{/snippet}
</Modal>

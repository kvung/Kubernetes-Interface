<script lang="ts">
	import Badge from '$components/Badge';
	import Button from '$components/Button';
	import EmptyState from '$components/EmptyState';
	import { Eye, EyeOff, Trash2 } from '$icons';
	import { MASK, autoresize, createReveal, formatBytes } from '$utils';
	import type { SecretEntry } from '$lib/types';

	type Props = {
		entries: SecretEntry[];
		disabled: boolean;
	};

	let { entries = $bindable(), disabled }: Props = $props();

	const reveal = createReveal();

	let newKey = $state('');

	const KEY_PATTERN = /^[A-Za-z0-9._-]+$/;

	const newKeyError = $derived.by(() => {
		const key = newKey.trim();
		if (!key) return null;
		if (!KEY_PATTERN.test(key)) return 'Only letters, digits, and - _ . are allowed.';
		if (entries.some((e) => e.key === key)) return 'That key already exists.';
		return null;
	});

	function addKey() {
		const key = newKey.trim();
		if (!key || newKeyError) return;

		entries = [...entries, { key, kind: 'text', value: '', bytes: 0 }];
		reveal.reveal(key);
		newKey = '';
	}

	function removeKey(key: string) {
		entries = entries.filter((e) => e.key !== key);
	}

	function byteLength(value: string) {
		return new TextEncoder().encode(value).length;
	}
</script>

<div class="space-y-3">
	{#each entries as entry, i (entry.key)}
		<div class="rounded-control border-line bg-surface border p-3">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div class="flex items-center gap-2">
					<span class="font-mono text-sm font-semibold">{entry.key}</span>
					{#if entry.kind === 'binary'}
						<Badge title="Not valid UTF-8 - preserved byte-for-byte and not editable here">
							binary
						</Badge>
					{/if}
					<span class="text-ink-subtle text-xs">
						{formatBytes(entry.kind === 'text' ? byteLength(entry.value) : entry.bytes)}
					</span>
				</div>

				{#if !disabled}
					<Button
						variant="link"
						tone="danger"
						size="sm"
						onclick={() => removeKey(entry.key)}
						title="Remove {entry.key}"
						aria-label="Remove {entry.key}"
					>
						<Trash2 size={16} aria-hidden="true" />
					</Button>
				{/if}
			</div>

			{#if entry.kind === 'binary'}
				<p class="rounded-field bg-surface-muted text-ink-muted mt-2 px-3 py-2 text-xs">
					Binary value - preserved unchanged when you save. Edit it with
					<span class="font-mono">kubectl</span> if you need to.
				</p>
			{:else}
				{@const shown = reveal.has(entry.key)}
				<div class="relative mt-2">
					{#if shown}
						<textarea
							bind:value={entries[i].value}
							{disabled}
							rows="1"
							spellcheck="false"
							autocapitalize="off"
							aria-label="Value for {entry.key}"
							{@attach autoresize(() => entry.value)}
							class="field block w-full resize-none py-2 pr-10 font-mono"
						></textarea>
					{:else}
						<div
							class="field text-ink-subtle w-full py-2 pr-10 font-mono tracking-widest select-none"
							aria-label="Value for {entry.key}, hidden"
						>
							{MASK}
						</div>
					{/if}

					<button
						type="button"
						onclick={() => reveal.toggle(entry.key)}
						title={shown ? 'Hide value' : 'Reveal value'}
						aria-label="{shown ? 'Hide' : 'Reveal'} value for {entry.key}"
						aria-pressed={shown}
						class="text-ink-subtle hover:text-ink hover:bg-surface-muted absolute top-1.5 right-1.5 rounded p-1 transition"
					>
						{#if shown}
							<EyeOff size={16} aria-hidden="true" />
						{:else}
							<Eye size={16} aria-hidden="true" />
						{/if}
					</button>
				</div>
			{/if}
		</div>
	{/each}

	{#if entries.length === 0}
		<EmptyState compact>This secret has no keys.</EmptyState>
	{/if}

	{#if !disabled}
		<div class="rounded-control border-line-strong border border-dashed p-3">
			<div class="flex flex-wrap items-center gap-2">
				<input
					bind:value={newKey}
					onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addKey())}
					placeholder="NEW_KEY"
					aria-label="New key name"
					aria-invalid={newKeyError ? 'true' : undefined}
					class="field flex-1 font-mono"
				/>
				<Button onclick={addKey} disabled={!newKey.trim() || !!newKeyError}>Add key</Button>
			</div>
			{#if newKeyError}
				<p class="text-danger mt-1.5 text-xs">{newKeyError}</p>
			{/if}
		</div>
	{/if}
</div>

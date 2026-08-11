<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		title: string;
		onclose: () => void;
		dismissible?: boolean;
		width?: string;
		subtitle?: Snippet;
		notice?: Snippet;
		footer?: Snippet;
		children: Snippet;
	};

	let {
		title,
		onclose,
		dismissible = true,
		width = 'w-[min(32rem,92vw)]',
		subtitle,
		notice,
		footer,
		children
	}: Props = $props();

	let dialog = $state<HTMLDialogElement>();

	$effect(() => {
		dialog?.showModal();
	});
</script>

<dialog
	bind:this={dialog}
	{onclose}
	oncancel={(e) => !dismissible && e.preventDefault()}
	onclick={(e) => dismissible && e.target === dialog && dialog?.close()}
	class="{width} panel m-auto p-0 text-ink backdrop:bg-scrim"
>
	<div class="border-b border-line px-5 py-4">
		<h2 class="text-base font-semibold">{title}</h2>
		{#if subtitle}
			<p class="mt-1 text-sm text-ink-muted">{@render subtitle()}</p>
		{/if}
	</div>

	{@render notice?.()}

	<div class="max-h-[50vh] overflow-y-auto px-5 py-4">
		{@render children()}
	</div>

	{#if footer}
		<div class="flex justify-end gap-2 border-t border-line px-5 py-3">
			{@render footer()}
		</div>
	{/if}
</dialog>

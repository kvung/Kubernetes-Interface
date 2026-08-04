<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	type Props = HTMLButtonAttributes & {
		variant?: 'primary' | 'secondary' | 'link';
		tone?: 'neutral' | 'danger';
		size?: 'sm' | 'md' | 'lg';
		children: Snippet;
	};

	let {
		variant = 'secondary',
		tone = 'neutral',
		size = 'md',
		type = 'button',
		class: extra = '',
		children,
		...rest
	}: Props = $props();

	const TEXT = { sm: 'text-xs', md: 'text-sm', lg: 'text-sm' };
	const PADDING = { sm: 'px-3 py-1.5', md: 'px-3 py-1.5', lg: 'px-4 py-2' };

	const VARIANT = {
		'primary-neutral': 'rounded-control bg-accent-solid text-white hover:bg-accent-solid-hover',
		'primary-danger': 'rounded-control bg-danger-solid text-white hover:bg-danger-solid-hover',
		'secondary-neutral': 'rounded-control border border-line-strong hover:bg-surface-muted',
		'secondary-danger':
			'rounded-control border border-line-strong text-danger hover:bg-surface-muted',
		'link-neutral': 'text-accent hover:underline',
		'link-danger': 'text-danger hover:underline'
	};

	const classes = $derived(
		[
			'font-semibold transition disabled:cursor-not-allowed disabled:opacity-40',
			TEXT[size],
			variant === 'link' ? '' : PADDING[size],
			VARIANT[`${variant}-${tone}` as keyof typeof VARIANT],
			extra
		]
			.filter(Boolean)
			.join(' ')
	);
</script>

<button {type} class={classes} {...rest}>
	{@render children()}
</button>

<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	type Props = Omit<HTMLInputAttributes, 'value' | 'type'> & {
		value: string;
		placeholder: string;
		label: string;
	};

	let {
		value = $bindable(),
		placeholder,
		label,
		class: extra = 'w-64',
		...rest
	}: Props = $props();
</script>

<input
	type="search"
	bind:value
	{placeholder}
	aria-label={label}
	class="field rounded-control {extra}"
	{...rest}
/>

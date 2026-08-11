<script lang="ts" generics="Value extends string | number">
	import { ChevronDown } from '$icons';

	type Option = { value: Value; label: string };

	type Props = {
		value: Value;
		options: Option[];
		label: string;
		onchange?: () => void;
		class?: string;
	};

	let { value = $bindable(), options, label, onchange, class: extra = '' }: Props = $props();
</script>

<div class="relative inline-flex {extra}">
	<select
		bind:value
		{onchange}
		aria-label={label}
		class="field w-full appearance-none rounded-control pr-9"
	>
		{#each options as option (option.value)}
			<option value={option.value}>{option.label}</option>
		{/each}
	</select>

	<ChevronDown
		size={14}
		class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-subtle"
		aria-hidden="true"
	/>
</div>

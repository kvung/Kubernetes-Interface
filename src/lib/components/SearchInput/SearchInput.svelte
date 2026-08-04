<script lang="ts">
	type Props = {
		value: string;
		placeholder: string;
		label: string;
		class?: string;
	};

	let { value = $bindable(), placeholder, label, class: extra = 'w-64' }: Props = $props();
</script>

<input
	type="search"
	bind:value
	{placeholder}
	aria-label={label}
	class="field rounded-control {extra}"
/>

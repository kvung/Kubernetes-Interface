<script lang="ts">
	import Alert from '$components/Alert';
	import type { DescribedError } from '$utils';

	type Props = {
		failure: DescribedError | null;
	};

	let { failure }: Props = $props();
</script>

{#if failure}
	<div class="mb-4">
		<Alert tone="amber" title="Could not refresh - showing the last data that loaded.">
			{failure.message}{failure.hint ? ` ${failure.hint}` : ''}
		</Alert>
	</div>
{/if}

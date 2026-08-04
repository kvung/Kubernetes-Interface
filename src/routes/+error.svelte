<script lang="ts">
	import { page } from '$app/state';
	import { Alert, Button } from '$components';
	import { goto } from '$app/navigation';
</script>

<div class="mx-auto max-w-2xl">
	<Alert title={page.error?.message ?? 'Something went wrong.'}>
		<p class="mt-1 text-xs font-semibold tracking-wide uppercase">Error {page.status}</p>

		{#if page.error?.hint}
			<p class="mt-2">{page.error.hint}</p>
		{/if}

		<div class="mt-5">
			<Button variant="primary" tone="danger" size="lg" onclick={() => goto('/')}>
				Back to namespaces
			</Button>
		</div>
	</Alert>
</div>

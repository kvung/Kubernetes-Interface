<script lang="ts">
	import Card from '$components/Card';
	import Select from '$components/Select';
	import Sparkline from '$components/Sparkline';
	import { daemonSetMetrics, deploymentMetrics, statefulSetMetrics } from '$remote';

	type Props = {
		namespace: string;
		name: string;
		kind: 'Deployment' | 'StatefulSet' | 'DaemonSet';
	};

	let { namespace, name, kind }: Props = $props();

	let minutes = $state(60);

	const query = $derived(
		kind === 'StatefulSet'
			? statefulSetMetrics({ namespace, name, minutes })
			: kind === 'DaemonSet'
				? daemonSetMetrics({ namespace, name, minutes })
				: deploymentMetrics({ namespace, name, minutes })
	);
</script>

<section class="mb-6">
	<div class="mb-3 flex flex-wrap items-center justify-between gap-3">
		<h2 class="text-sm font-semibold">Metrics</h2>
		<label class="flex items-center gap-2 text-sm text-ink-muted">
			Range
			<Select
				bind:value={minutes}
				label="Metrics range"
				options={[
					{ value: 30, label: '30 minutes' },
					{ value: 60, label: '1 hour' },
					{ value: 360, label: '6 hours' },
					{ value: 1440, label: '24 hours' }
				]}
			/>
		</label>
	</div>

	<Card>
		<svelte:boundary>
			{@const series = await query}

			{#if series.length === 0}
				<p class="px-4 py-6 text-center text-sm text-ink-subtle">
					No metrics returned. Prometheus is queried through the API server at
					<span class="font-mono">monitoring/kube-prometheus-stack-prometheus:9090</span>; set
					PROMETHEUS_NAMESPACE, PROMETHEUS_SERVICE or PROMETHEUS_PORT if yours differs.
				</p>
			{:else}
				<div class="grid gap-6 px-4 py-4 sm:grid-cols-2">
					{#each series as item (item.key)}
						<Sparkline series={item} />
					{/each}
				</div>
			{/if}

			{#snippet pending()}
				<p class="px-4 py-6 text-center text-sm text-ink-subtle">Loading metrics…</p>
			{/snippet}

			{#snippet failed(error)}
				<p class="px-4 py-6 text-center text-sm text-ink-subtle">
					Could not load metrics: {error instanceof Error ? error.message : 'unknown error'}
				</p>
			{/snippet}
		</svelte:boundary>
	</Card>
</section>

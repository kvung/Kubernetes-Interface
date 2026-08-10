<script lang="ts">
	import { untrack } from 'svelte';
	import { Alert, Button, Modal, Select } from '$components';
	import { RefreshCw } from '$icons';
	import { readPodLogs } from '$remote';
	import type { PodInfo } from '$lib/types';

	type Props = {
		namespace: string;
		pods: PodInfo[];
		containers: string[];
		onclose: () => void;
	};

	let { namespace, pods, containers, onclose }: Props = $props();

	let pod = $state(untrack(() => pods[0]?.name ?? ''));
	let container = $state(untrack(() => containers[0] ?? ''));
	let tailLines = $state(100);
	let previous = $state(false);
	let follow = $state(true);

	let logs = $state('');
	let loading = $state(false);
	let failure = $state<string | null>(null);

	async function load() {
		if (!pod) return;

		loading = true;
		failure = null;
		try {
			logs = await readPodLogs({
				namespace,
				pod,
				container: container || undefined,
				tailLines,
				previous
			});
		} catch (err) {
			logs = '';
			failure = err instanceof Error ? err.message : 'Could not read logs.';
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		pod;
		container;
		tailLines;
		previous;
		load();
	});

	$effect(() => {
		if (!follow || previous) return;
		const timer = setInterval(load, 3000);
		return () => clearInterval(timer);
	});

	const lines = $derived(logs ? logs.split('\n').filter(Boolean) : []);
</script>

<Modal title="Logs" width="w-[min(72rem,94vw)]" {onclose}>
	{#snippet subtitle()}
		<span class="font-mono">{namespace}/{pod}</span>
	{/snippet}

	<div class="mb-3 flex flex-wrap items-center gap-3 text-sm">
		<label class="text-ink-muted flex items-center gap-2">
			Pod
			<Select
				bind:value={pod}
				label="Pod"
				class="max-w-72"
				options={pods.map((p) => ({ value: p.name, label: p.name }))}
			/>
		</label>

		{#if containers.length > 1}
			<label class="text-ink-muted flex items-center gap-2">
				Container
				<Select
					bind:value={container}
					label="Container"
					options={containers.map((c) => ({ value: c, label: c }))}
				/>
			</label>
		{/if}

		<label class="text-ink-muted flex items-center gap-2">
			Tail
			<Select
				bind:value={tailLines}
				label="Lines to tail"
				options={[100, 200, 500, 1000, 5000].map((n) => ({ value: n, label: String(n) }))}
			/>
		</label>

		<label class="text-ink-muted flex items-center gap-2">
			<input type="checkbox" bind:checked={follow} disabled={previous} class="accent-accent-solid" />
			Follow
		</label>

		<label
			class="text-ink-muted flex items-center gap-2"
			title="Show logs from the previous container instance - useful after a crash"
		>
			<input type="checkbox" bind:checked={previous} class="accent-accent-solid" />
			Previous
		</label>

		<Button size="sm" onclick={load} disabled={loading} title="Reload" aria-label="Reload logs">
			<RefreshCw size={16} aria-hidden="true" />
		</Button>
	</div>

	{#if failure}
		<Alert>{failure}</Alert>
	{:else if loading && lines.length === 0}
		<p class="text-ink-subtle py-8 text-center text-sm">Loading logs…</p>
	{:else if lines.length === 0}
		<p class="text-ink-subtle py-8 text-center text-sm">
			No log output{previous ? ' from the previous container instance' : ''}.
		</p>
	{:else}
		<pre
			class="bg-field border-line max-h-[60vh] overflow-auto rounded border p-3 font-mono text-xs leading-relaxed">{lines.join(
				'\n'
			)}</pre>
		<p class="text-ink-subtle mt-2 text-xs">{lines.length} lines</p>
	{/if}
</Modal>

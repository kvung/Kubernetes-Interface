<script lang="ts">
	import Alert from '$components/Alert';
	import Badge from '$components/Badge';
	import Button from '$components/Button';
	import Card from '$components/Card';
	import EmptyState from '$components/EmptyState';
	import Modal from '$components/Modal';
	import RolloutStatus from '$components/RolloutStatus';
	import { SvelteSet } from 'svelte/reactivity';
	import { restartWorkload } from '$remote';
	import type { Consumer, ContextRef, SecretReference } from '$lib/types';

	type Props = {
		consumers: Consumer[];
		namespace: string;
		secretName: string;
		context: ContextRef | undefined;
		dirty: boolean;
	};

	let { consumers, namespace, secretName, context, dirty }: Props = $props();

	const watching = new SvelteSet<string>();
	const inFlight = new SvelteSet<string>();

	let failure = $state<string | null>(null);
	let pendingConfirm = $state<Consumer[] | null>(null);

	const tone = $derived(context?.protected ? ('danger' as const) : ('neutral' as const));

	const idOf = (c: { kind: string; name: string }) => `${c.kind}/${c.name}`;

	function describe(ref: SecretReference): string {
		switch (ref.via) {
			case 'envFrom':
				return `all keys as env in ${ref.container}`;
			case 'env':
				return `${ref.envVar} ← ${ref.key} in ${ref.container}`;
			case 'volume':
			case 'projected':
				return ref.mounts.length > 0
					? `mounted at ${ref.mounts.join(', ')}`
					: `volume ${ref.volume} (not mounted)`;
			case 'imagePullSecret':
				return 'image pull secret';
		}
	}

	async function restart(targets: Consumer[]) {
		pendingConfirm = null;
		failure = null;

		for (const target of targets) {
			inFlight.add(idOf(target));
			watching.add(idOf(target));
		}

		const results = await Promise.allSettled(
			targets.map((t) => restartWorkload({ kind: t.kind, namespace, name: t.name }))
		);

		const failed = results
			.map((r, i) => ({ r, target: targets[i] }))
			.filter(({ r }) => r.status === 'rejected');

		if (failed.length > 0) {
			const first = failed[0].r as PromiseRejectedResult;
			failure =
				failed.length === 1
					? `${idOf(failed[0].target)}: ${first.reason?.message ?? 'restart failed'}`
					: `${failed.length} restarts failed. First: ${first.reason?.message ?? 'unknown error'}`;
			for (const { target } of failed) watching.delete(idOf(target));
		}

		for (const target of targets) inFlight.delete(idOf(target));
	}
</script>

<Card>
	{#snippet header()}
		<div>
			<h2 class="text-sm font-semibold">Consumers</h2>
			<p class="text-xs text-ink-subtle">
				Workloads referencing <span class="font-mono">{secretName}</span>
			</p>
		</div>

		{#if consumers.length > 1}
			<Button size="sm" disabled={inFlight.size > 0} onclick={() => (pendingConfirm = consumers)}>
				Restart all {consumers.length}
			</Button>
		{/if}
	{/snippet}

	{#if dirty && consumers.length > 0}
		<Alert tone="amber" flush>
			You have unsaved changes. Restarting now rolls out the values currently in the cluster, not
			your edits.
		</Alert>
	{/if}

	{#if failure}
		<Alert flush>{failure}</Alert>
	{/if}

	{#if consumers.length === 0}
		<EmptyState variant="plain">
			No workload in this namespace references this secret.
		</EmptyState>
	{:else}
		<ul class="divide-y divide-line">
			{#each consumers as consumer (idOf(consumer))}
				{@const id = idOf(consumer)}
				<li class="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
					<div class="min-w-0">
						<div class="flex items-center gap-2">
							<Badge>{consumer.kind}</Badge>
							<span class="font-mono text-sm font-medium">{consumer.name}</span>
						</div>
						<ul class="mt-1 space-y-0.5">
							{#each consumer.references as ref, i (i)}
								<li class="text-xs text-ink-subtle">
									{describe(ref)}{#if ref.via !== 'imagePullSecret' && ref.optional}
										<span class="italic"> (optional)</span>
									{/if}
								</li>
							{/each}
						</ul>
					</div>

					<div class="flex items-center gap-3">
						{#if watching.has(id)}
							<RolloutStatus kind={consumer.kind} {namespace} name={consumer.name} watching />
						{/if}
						<Button
							size="sm"
							disabled={inFlight.has(id)}
							onclick={() => (pendingConfirm = [consumer])}
						>
							{inFlight.has(id) ? 'Restarting…' : 'Restart'}
						</Button>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</Card>

{#if pendingConfirm}
	{@const targets = pendingConfirm}
	<Modal
		title={targets.length === 1
			? `Restart ${targets[0].name}?`
			: `Restart ${targets.length} workloads?`}
		onclose={() => (pendingConfirm = null)}
	>
		{#snippet subtitle()}
			This triggers a rolling restart in <span class="font-mono">{namespace}</span> on
			<span class="font-semibold {context?.protected ? 'text-danger' : ''}">
				{context?.env ?? 'the current cluster'}
			</span>. Pods will be replaced with new ones that pick up the current secret values.
		{/snippet}

		<ul class="space-y-1">
			{#each targets as target (idOf(target))}
				<li class="font-mono text-xs text-ink-muted">
					{target.kind}/{target.name}
				</li>
			{/each}
		</ul>

		{#snippet footer()}
			<Button size="lg" onclick={() => (pendingConfirm = null)}>Cancel</Button>
			<Button variant="primary" {tone} size="lg" onclick={() => restart(targets)}>Restart</Button>
		{/snippet}
	</Modal>
{/if}

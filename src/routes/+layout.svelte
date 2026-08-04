<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import { ContextSwitcher } from '$components';
	import { listContexts } from '$remote';

	let { children } = $props();

	const contexts = listContexts();
	const active = $derived(
		contexts.current?.contexts.find((c) => c.id === contexts.current?.activeId)
	);

	const crumbs = $derived.by(() => {
		const [, ns, namespace, , secret] = page.url.pathname.split('/');
		if (ns !== 'ns' || !namespace) return [];

		const trail = [{ label: decodeURIComponent(namespace), href: `/ns/${namespace}` }];
		if (secret) trail.push({ label: decodeURIComponent(secret), href: page.url.pathname });
		return trail;
	});
</script>

<svelte:head>
	<title>{active ? `${active.env} · ` : ''}Kubernetes Interface</title>
</svelte:head>

<div class="flex min-h-full flex-col">
	{#if active?.protected}
		<div class="bg-danger-solid px-4 py-1.5 text-center text-sm font-semibold text-white">
			You are connected to {active.env} - changes here affect production.
		</div>
	{/if}

	<header class="border-line bg-surface border-b px-4 py-3">
		<div class="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
			<nav class="flex items-center gap-2 text-sm" aria-label="Breadcrumb">
				<a href="/" class="text-ink hover:text-accent font-semibold"> Namespaces </a>
				{#each crumbs as crumb (crumb.href)}
					<span class="text-ink-subtle" aria-hidden="true">/</span>
					<a href={crumb.href} class="text-ink-muted hover:text-accent font-mono">
						{crumb.label}
					</a>
				{/each}
			</nav>

			{#if contexts.current}
				<ContextSwitcher {...contexts.current} />
			{/if}
		</div>
	</header>

	<main class="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
		<svelte:boundary>
			{@render children()}

			{#snippet pending()}
				<p class="text-ink-subtle py-12 text-center text-sm">Loading…</p>
			{/snippet}
		</svelte:boundary>
	</main>

	<footer class="border-line bg-surface sticky bottom-0 z-10 border-t px-4 py-3">
		<div
			class="text-ink-subtle mx-auto flex max-w-5xl flex-wrap items-center gap-x-2 gap-y-1 text-xs"
		>
			{#if active}
				<span>
					Connected to
					<span class="font-semibold {active.protected ? 'text-danger' : 'text-ink'}">
						{active.env}
					</span>
				</span>
				<span aria-hidden="true">·</span>
				<span class="font-mono" title="kubeconfig context">{active.context}</span>
				<span aria-hidden="true">·</span>
				<span class="font-mono break-all" title="API server">{active.server}</span>
			{:else}
				<span>Not connected to a cluster.</span>
			{/if}
		</div>
	</footer>
</div>

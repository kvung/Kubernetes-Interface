<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import { Breadcrumb, Button, ContextSwitcher, Sidebar } from '$components';
	import { Menu, X } from '$icons';
	import { listContexts } from '$remote';
	import { describeError } from '$utils';

	let { children } = $props();

	const contexts = listContexts();
	const active = $derived(
		contexts.current?.contexts.find((c) => c.id === contexts.current?.activeId)
	);

	let drawerOpen = $state(false);

	const root = $derived(
		page.url.pathname.startsWith('/pods')
			? { label: 'Pods', href: '/pods' }
			: page.url.pathname.startsWith('/nodes')
				? { label: 'Nodes', href: '/nodes' }
				: page.url.pathname.startsWith('/deployments')
					? { label: 'Deployments', href: '/deployments' }
					: page.url.pathname.startsWith('/statefulsets')
						? { label: 'Stateful Sets', href: '/statefulsets' }
						: page.url.pathname.startsWith('/daemonsets')
							? { label: 'Daemon Sets', href: '/daemonsets' }
							: { label: 'Namespaces', href: '/namespaces' }
	);

	const crumbs = $derived.by(() => {
		const [, section, first, third, fourth] = page.url.pathname.split('/');

		if (section === 'ns' && first) {
			const trail = [{ label: decodeURIComponent(first), href: `/ns/${first}` }];
			if (fourth) trail.push({ label: decodeURIComponent(fourth), href: page.url.pathname });
			return trail;
		}

		if (section === 'nodes' && first) {
			return [{ label: decodeURIComponent(first), href: page.url.pathname }];
		}

		if (
			(section === 'pods' ||
				section === 'deployments' ||
				section === 'statefulsets' ||
				section === 'daemonsets') &&
			first
		) {
			return [
				{ label: decodeURIComponent(first), href: `/ns/${first}` },
				{ label: decodeURIComponent(third ?? ''), href: page.url.pathname }
			];
		}

		return [];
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

	<div class="flex flex-1">
		<aside class="hidden w-56 shrink-0 border-r border-line bg-surface md:block">
			<div class="sticky top-0">
				<Sidebar />
			</div>
		</aside>

		{#if drawerOpen}
			<div class="fixed inset-0 z-30 md:hidden">
				<button
					type="button"
					class="absolute inset-0 bg-scrim"
					aria-label="Close navigation"
					onclick={() => (drawerOpen = false)}
				></button>
				<aside class="absolute inset-y-0 left-0 w-56 border-r border-line bg-surface shadow-lg">
					<Sidebar onnavigate={() => (drawerOpen = false)} />
				</aside>
			</div>
		{/if}

		<div class="flex min-w-0 flex-1 flex-col">
			<header class="border-b border-line bg-surface px-4 py-3">
				<div class="mx-auto flex max-w-[110rem] flex-wrap items-center justify-between gap-3">
					<div class="flex items-center gap-2">
						<button
							type="button"
							onclick={() => (drawerOpen = !drawerOpen)}
							aria-label={drawerOpen ? 'Close navigation' : 'Open navigation'}
							aria-expanded={drawerOpen}
							class="rounded p-1 text-ink-muted transition hover:bg-surface-muted hover:text-ink md:hidden"
						>
							{#if drawerOpen}
								<X size={18} aria-hidden="true" />
							{:else}
								<Menu size={18} aria-hidden="true" />
							{/if}
						</button>

						<a href="/" class="text-sm font-semibold text-ink hover:text-accent">
							Kubernetes Interface
						</a>
					</div>

					{#if contexts.current}
						<ContextSwitcher {...contexts.current} />
					{/if}
				</div>
			</header>

			<main class="mx-auto w-full max-w-[110rem] flex-1 px-6 py-6">
				<Breadcrumb {root} {crumbs} />

				<svelte:boundary>
					{@render children()}

					{#snippet pending()}
						<p class="py-12 text-center text-sm text-ink-subtle">Loading…</p>
					{/snippet}

					{#snippet failed(error, reset)}
						{@const described = describeError(error)}
						<div
							class="mx-auto max-w-2xl rounded-panel border border-line bg-surface p-6"
							role="alert"
						>
							<h2 class="text-base font-semibold text-danger">{described.message}</h2>
							{#if described.hint}
								<p class="mt-2 text-sm text-ink-muted">{described.hint}</p>
							{/if}
							<div class="mt-5 flex gap-2">
								<Button variant="primary" onclick={reset}>Try again</Button>
								<Button onclick={() => location.reload()}>Reload page</Button>
							</div>
						</div>
					{/snippet}
				</svelte:boundary>
			</main>
		</div>
	</div>

	<footer class="sticky bottom-0 z-10 border-t border-line bg-surface px-4 py-3">
		<div
			class="mx-auto flex max-w-[110rem] flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-subtle"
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

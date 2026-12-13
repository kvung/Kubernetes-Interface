import { describeError, type DescribedError } from './errors';

type Refreshable = { refresh: () => Promise<unknown> };

type RefresherOptions = {
	intervalMs?: number;
	live?: boolean;
};

export function createRefresher(
	queries: () => Refreshable[],
	{ intervalMs = 5000, live: initialLive = false }: RefresherOptions = {}
) {
	let failure = $state<DescribedError | null>(null);
	let live = $state(initialLive);
	let inFlight = false;

	async function refresh() {
		if (inFlight) return;

		inFlight = true;
		try {
			await Promise.all(queries().map((query) => query.refresh()));
			failure = null;
		} catch (err) {
			failure = describeError(err);
		} finally {
			inFlight = false;
		}
	}

	$effect(() => {
		if (!live) return;

		const timer = setInterval(() => void refresh(), intervalMs);
		return () => clearInterval(timer);
	});

	return {
		refresh,
		get failure() {
			return failure;
		},
		get live() {
			return live;
		},
		set live(value: boolean) {
			live = value;
		}
	};
}

export type Refresher = ReturnType<typeof createRefresher>;

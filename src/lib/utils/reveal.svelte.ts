import { SvelteSet } from 'svelte/reactivity';

export function createReveal(initial: Iterable<string> = []) {
	const keys = new SvelteSet(initial);

	return {
		has: (key: string) => keys.has(key),
		toggle: (key: string) => {
			if (!keys.delete(key)) keys.add(key);
		},
		reveal: (key: string) => keys.add(key),
		hideAll: () => keys.clear()
	};
}

export type Reveal = ReturnType<typeof createReveal>;

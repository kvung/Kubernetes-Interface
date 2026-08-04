import type { SecretEntry } from '$lib/types';

export type Change =
	| { kind: 'added'; key: string; after: SecretEntry }
	| { kind: 'removed'; key: string; before: SecretEntry }
	| { kind: 'changed'; key: string; before: SecretEntry; after: SecretEntry };

export function diffEntries(before: SecretEntry[], after: SecretEntry[]): Change[] {
	const beforeByKey = new Map(before.map((e) => [e.key, e]));
	const afterByKey = new Map(after.map((e) => [e.key, e]));
	const changes: Change[] = [];

	for (const entry of after) {
		const previous = beforeByKey.get(entry.key);
		if (!previous) {
			changes.push({ kind: 'added', key: entry.key, after: entry });
		} else if (previous.value !== entry.value || previous.kind !== entry.kind) {
			changes.push({ kind: 'changed', key: entry.key, before: previous, after: entry });
		}
	}

	for (const entry of before) {
		if (!afterByKey.has(entry.key)) {
			changes.push({ kind: 'removed', key: entry.key, before: entry });
		}
	}

	return changes.sort((a, b) => a.key.localeCompare(b.key));
}

import * as v from 'valibot';
import { command, getRequestEvent, query } from '$app/server';
import { error } from '@sveltejs/kit';
import { CONTEXT_COOKIE, activeContextRef, listContextRefs } from '$server/kube';
import type { ContextList } from '$lib/types';

export const listContexts = query(async (): Promise<ContextList> => {
	return { contexts: listContextRefs(), activeId: activeContextRef().id };
});

export const setContext = command(v.string(), async (id) => {
	const target = listContextRefs().find((ref) => ref.id === id);

	if (!target) {
		error(400, {
			message: `Unknown environment "${id}".`,
			hint: 'It may have been removed from .env since this page was loaded. Reload and try again.'
		});
	}

	getRequestEvent().cookies.set(CONTEXT_COOKIE, id, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: false,
		maxAge: 60 * 60 * 24 * 30
	});

	await listContexts().refresh();

	return target;
});

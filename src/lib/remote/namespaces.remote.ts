import * as v from 'valibot';
import { command, query } from '$app/server';
import * as namespaces from '$server/namespaces';

const dnsLabel = v.pipe(
	v.string(),
	v.trim(),
	v.nonEmpty('Enter a name.'),
	v.maxLength(63, 'Namespace names are at most 63 characters.'),
	v.regex(
		/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/,
		'Use lowercase letters, digits and dashes, starting and ending with a letter or digit.'
	)
);

export const listNamespaces = query(namespaces.listNamespaces);

export const createNamespace = command(dnsLabel, async (name) => {
	const created = await namespaces.createNamespace(name);
	await listNamespaces().refresh();
	return created;
});

export const deleteNamespace = command(dnsLabel, async (name) => {
	await namespaces.deleteNamespace(name);
	await listNamespaces().refresh();
});

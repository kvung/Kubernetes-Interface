import * as v from 'valibot';
import { command, query } from '$app/server';
import * as secrets from '$server/secrets';
import { findConsumers } from './workloads.remote';

const dnsLabel = v.pipe(v.string(), v.regex(/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/), v.maxLength(63));
const dnsSubdomain = v.pipe(
	v.string(),
	v.regex(/^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/),
	v.maxLength(253)
);

const secretLocation = v.object({ namespace: dnsLabel, name: dnsSubdomain });

const entrySchema = v.object({
	key: v.pipe(v.string(), v.regex(/^[A-Za-z0-9._-]+$/), v.maxLength(253)),
	kind: v.picklist(['text', 'binary']),
	value: v.string(),
	bytes: v.number()
});

export const listSecrets = query(dnsLabel, (namespace) => secrets.listSecrets(namespace));

export const getSecret = query(secretLocation, ({ namespace, name }) =>
	secrets.getSecret(namespace, name)
);

export const saveSecret = command(
	v.object({
		namespace: dnsLabel,
		name: dnsSubdomain,
		resourceVersion: v.pipe(v.string(), v.nonEmpty()),
		entries: v.array(entrySchema)
	}),
	async (input) => {
		const updated = await secrets.saveSecret(input);

		await getSecret({ namespace: input.namespace, name: input.name }).set(updated);
		await findConsumers({ namespace: input.namespace, secretName: input.name }).refresh();

		return updated;
	}
);

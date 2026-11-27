import { isIPv4 } from 'node:net';
import { env } from '$env/dynamic/private';
import { json } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import {
	paddleConfig,
	syncPaddleSubscription,
	validPaddleId,
	verifyPaddleSignature
} from '$lib/server/paddle-billing';
import type { RequestHandler } from './$types';

const acknowledged = () => new Response(null, { status: 200 });

let liveSources: { addresses: Set<string>; expiresAt: number } | undefined;
let refreshingSources: Promise<Set<string>> | undefined;

async function fetchLiveSources() {
	const response = await fetch('https://api.paddle.com/ips', {
		redirect: 'error',
		signal: AbortSignal.timeout(3000)
	});
	if (!response.ok) throw new Error('Paddle IP list unavailable');
	const cidrs: unknown = (await response.json())?.data?.ipv4_cidrs;
	if (
		!Array.isArray(cidrs) ||
		!cidrs.length ||
		!cidrs.every((value) => typeof value === 'string' && value.endsWith('/32') && isIPv4(value.slice(0, -3)))
	) throw new Error('Unexpected Paddle IP list');
	const addresses = new Set<string>(cidrs.map((value) => value.slice(0, -3)));
	liveSources = { addresses, expiresAt: Date.now() + 5 * 60_000 };
	return addresses;
}

async function paddleLiveSources() {
	if (liveSources && liveSources.expiresAt > Date.now()) return liveSources.addresses;
	refreshingSources ??= fetchLiveSources().finally(() => { refreshingSources = undefined; });
	return refreshingSources;
}

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const config = paddleConfig();
	if (!config) return json({ error: 'Billing is unavailable.' }, { status: 503 });
	const signature = request.headers.get('paddle-signature');
	if (!signature) return json({ error: 'Invalid signature.' }, { status: 401 });
	const raw = Buffer.from(await request.arrayBuffer());
	if (raw.length > 256 * 1024)
		return json({ error: 'Notification is too large.' }, { status: 413 });
	if (!verifyPaddleSignature(raw, signature, config.webhookSecret)) {
		return json({ error: 'Invalid signature.' }, { status: 401 });
	}
	if (!config.sandbox) {
		try {
			// Vercel overwrites X-Forwarded-For with its observed client address.
			const source = env.VERCEL === '1'
				? request.headers.get('x-forwarded-for')
				: getClientAddress();
			if (!source || !isIPv4(source) || !(await paddleLiveSources()).has(source))
				return json({ error: 'Webhook source is not allowed.' }, { status: 403 });
		} catch {
			return json({ error: 'Could not verify webhook source.' }, { status: 503 });
		}
	}

	let notice;
	try {
		notice = JSON.parse(raw.toString('utf8'));
	} catch {
		return json({ error: 'Invalid notification.' }, { status: 400 });
	}
	const type = notice?.event_type;
	const data = notice?.data;
	if (typeof type !== 'string' || !data)
		return json({ error: 'Invalid notification.' }, { status: 400 });
	const subscriptionId = type === 'transaction.completed' ? data.subscription_id : data.id;
	if (!validPaddleId(subscriptionId, 'sub')) return acknowledged();

	try {
		type Owner = { user_id: number; transaction_id: string };
		let owner: Owner | undefined;
		if (type === 'transaction.completed' || type === 'subscription.created') {
			const transaction = type === 'transaction.completed' ? data.id : data.transaction_id;
			if (!validPaddleId(transaction, 'txn')) return acknowledged();
			[owner] = await db.query<Owner>(
				'SELECT user_id, transaction_id FROM paddle_checkouts WHERE transaction_id = $1',
				[transaction]
			);
		} else if (type.startsWith('subscription.')) {
			[owner] = await db.query<Owner>(
				`SELECT c.user_id, c.transaction_id FROM paddle_subscriptions s
				  JOIN paddle_checkouts c USING (transaction_id) WHERE s.subscription_id = $1`,
				[subscriptionId]
			);
		}
		if (owner) await syncPaddleSubscription(config, owner, subscriptionId);
		return acknowledged();
	} catch {
		console.error('Paddle subscription synchronization failed');
		return json({ error: 'Could not synchronize subscription.' }, { status: 502 });
	}
};

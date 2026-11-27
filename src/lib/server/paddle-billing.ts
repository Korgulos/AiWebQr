import { env } from '$env/dynamic/private';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { db } from './db';

export function paddleConfig() {
	const sandbox = env.PADDLE_ENV === 'sandbox';
	if (
		(!sandbox && env.PADDLE_ENV !== 'production') ||
		(sandbox && env.VERCEL_ENV === 'production') ||
		!env.PADDLE_API_KEY ||
		!env.PADDLE_WEBHOOK_SECRET ||
		!/^pri_[a-z0-9]{26}$/.test(env.PADDLE_PRO_PRICE_ID || '') ||
		!env.PADDLE_CLIENT_TOKEN?.startsWith(sandbox ? 'test_' : 'live_')
	)
		return null;
	try {
		const checkout = new URL(env.PADDLE_CHECKOUT_URL || '');
		if (
			checkout.protocol !== 'https:' ||
			checkout.pathname !== '/billing/checkout' ||
			checkout.username ||
			checkout.password ||
			checkout.search ||
			checkout.hash
		)
			return null;
		return {
			sandbox,
			checkout,
			apiKey: env.PADDLE_API_KEY,
			priceId: env.PADDLE_PRO_PRICE_ID!,
			annualPriceId: validPaddleId(env.PADDLE_PRO_ANNUAL_PRICE_ID, 'pri')
				? env.PADDLE_PRO_ANNUAL_PRICE_ID
				: undefined,
			previousPriceId: sandbox && validPaddleId(env.PADDLE_SANDBOX_PREVIOUS_PRICE_ID, 'pri')
				? env.PADDLE_SANDBOX_PREVIOUS_PRICE_ID
				: undefined,
			clientToken: env.PADDLE_CLIENT_TOKEN,
			webhookSecret: env.PADDLE_WEBHOOK_SECRET
		};
	} catch {
		return null;
	}
}

type PaddleConfig = NonNullable<ReturnType<typeof paddleConfig>>;

export async function paddleApi<T>(
	config: PaddleConfig,
	path: string,
	body?: object,
	method = body ? 'POST' : 'GET'
) {
	const base = config.sandbox ? 'https://sandbox-api.paddle.com' : 'https://api.paddle.com';
	const response = await fetch(base + path, {
		method,
		headers: {
			Authorization: `Bearer ${config.apiKey}`,
			'Content-Type': 'application/json',
			'Paddle-Version': '1'
		},
		body: body ? JSON.stringify(body) : undefined,
		redirect: 'error',
		signal: AbortSignal.timeout(4_000)
	});
	if (!response.ok) throw new Error(`Paddle request failed (${response.status})`);
	return ((await response.json()) as { data: T }).data;
}

export function validPaddleId(value: unknown, prefix: 'txn' | 'sub' | 'ctm' | 'pri'): value is string {
	return typeof value === 'string' && new RegExp(`^${prefix}_[a-z0-9]{26}$`).test(value);
}

export function verifyPaddleSignature(raw: Buffer, header: string, secret: string) {
	const parts = header.split(';').map((part) => part.trim().split('=', 2));
	const timestamp = parts.find(([key]) => key === 'ts')?.[1];
	if (
		!timestamp ||
		!/^\d{1,12}$/.test(timestamp) ||
		Math.abs(Date.now() / 1000 - Number(timestamp)) > 5
	)
		return false;
	const digest = createHmac('sha256', secret)
		.update(timestamp + ':')
		.update(raw)
		.digest();
	return parts.some(
		([key, value]) =>
			key === 'h1' &&
			/^[a-f0-9]{64}$/i.test(value ?? '') &&
			timingSafeEqual(digest, Buffer.from(value, 'hex'))
	);
}

export async function paddleSubscription(userId: number) {
	const [subscription] = await db.query<{ subscription_id: string; customer_id: string; status: string }>(
		`SELECT s.subscription_id, s.customer_id, s.status FROM paddle_subscriptions s JOIN paddle_checkouts c USING (transaction_id)
		  WHERE c.user_id = $1 ORDER BY (s.status <> 'canceled') DESC, (s.status IN ('active', 'trialing', 'past_due')) DESC,
		    s.provider_updated_at DESC LIMIT 1`,
		[userId]
	);
	return subscription ?? null;
}

export async function paddleCustomer(userId: number) {
	return (await paddleSubscription(userId))?.customer_id ?? null;
}

export async function syncPaddleSubscription(
	config: PaddleConfig,
	owner: { user_id: number; transaction_id: string },
	subscriptionId: string
) {
	const subscription = await paddleApi<{
		id: string;
		customer_id: string;
		status: string;
		updated_at: string;
		items: { price: { id: string } }[];
	}>(config, `/subscriptions/${subscriptionId}`);
	if (
		subscription.id !== subscriptionId ||
		!validPaddleId(subscription.customer_id, 'ctm') ||
		!Number.isFinite(Date.parse(subscription.updated_at)) ||
		!['active', 'trialing', 'past_due', 'paused', 'canceled'].includes(subscription.status)
	)
		throw new Error('Invalid Paddle subscription data');
	const eligible = subscription.items.some(({ price }) => price.id === config.priceId || price.id === config.annualPriceId || price.id === config.previousPriceId);

	const client = await db.getClient();
	try {
		await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
		await client.query('SELECT 1 FROM users WHERE user_id = $1 FOR NO KEY UPDATE', [owner.user_id]);
		const result = await client.query(
			`INSERT INTO paddle_subscriptions (subscription_id, transaction_id, customer_id, status, provider_updated_at, eligible)
			  SELECT $1, transaction_id, $3, $4, $5, $7 FROM paddle_checkouts
			  WHERE transaction_id = $2 AND user_id = $6
			  ON CONFLICT (subscription_id) DO UPDATE SET customer_id = EXCLUDED.customer_id,
			    status = EXCLUDED.status, provider_updated_at = EXCLUDED.provider_updated_at, eligible = EXCLUDED.eligible
			  WHERE paddle_subscriptions.transaction_id = EXCLUDED.transaction_id
			    AND paddle_subscriptions.provider_updated_at <= EXCLUDED.provider_updated_at
			  RETURNING subscription_id`,
			[
				subscriptionId,
				owner.transaction_id,
				subscription.customer_id,
				subscription.status,
				subscription.updated_at,
				owner.user_id,
				eligible
			]
		);
		if (result.rows.length) {
			await client.query(
				`UPDATE users SET subscription = EXISTS (
				    SELECT 1 FROM paddle_subscriptions s JOIN paddle_checkouts c USING (transaction_id)
				     WHERE c.user_id = $1 AND s.eligible AND s.status IN ('active', 'trialing', 'past_due')
				  ) WHERE user_id = $1`,
				[owner.user_id]
			);
		}
		await client.query('COMMIT');
	} catch (error) {
		await client.query('ROLLBACK');
		throw error;
	} finally {
		client.release();
	}
}

export async function closeBillingBeforeAccountDeletion(
	client: Awaited<ReturnType<typeof db.getClient>>,
	userId: number
) {
	const { rows } = await client.query<{ transaction_id: string; status: string | null }>(
		`SELECT c.transaction_id, s.status FROM paddle_checkouts c
		 LEFT JOIN paddle_subscriptions s USING (transaction_id)
		 WHERE c.user_id = $1 AND c.canceled_at IS NULL AND s.status IS DISTINCT FROM 'canceled'`,
		[userId]
	);
	if (rows.some(({ status }) => status !== null)) {
		return 'Cancel your Paddle subscription and wait for it to end before deleting your account.';
	}
	if (!rows.length) return null;

	const config = paddleConfig();
	if (!config) return 'Could not verify that your Paddle checkout is closed.';
	for (const { transaction_id } of rows) {
		if (!validPaddleId(transaction_id, 'txn'))
			return 'Could not verify that your Paddle checkout is closed.';
		const path = `/transactions/${transaction_id}`;
		const transaction = await paddleApi<{ status: string }>(config, path);
		if (transaction.status === 'canceled') continue;
		if (!['draft', 'ready'].includes(transaction.status)) {
			return 'Your Paddle checkout is still being processed. Try deleting your account after it finishes.';
		}
		const canceled = await paddleApi<{ status: string }>(
			config,
			path,
			{ status: 'canceled' },
			'PATCH'
		);
		if (canceled.status !== 'canceled')
			return 'Could not verify that your Paddle checkout is closed.';
	}
	return null;
}

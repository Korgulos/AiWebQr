import { json } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { paddleApi, paddleConfig, validPaddleId } from '$lib/server/paddle-billing';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) return json({ error: 'Unauthorized' }, { status: 401 });
	const config = paddleConfig();
	if (!config || url.origin !== config.checkout.origin)
		return json({ error: 'Billing is unavailable.' }, { status: 503 });
	const userId = locals.user.user_id;

	const client = await db.getClient();
	try {
		await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
		const {
			rows: [account]
		} = await client.query<{ subscription: boolean | null }>(
			'SELECT subscription FROM users WHERE user_id = $1 FOR NO KEY UPDATE',
			[userId]
		);
		if (!account || account.subscription) {
			await client.query('ROLLBACK');
			return json({ error: 'This account already has access to Pro.' }, { status: 409 });
		}

		const {
			rows: [previous]
		} = await client.query<{ transaction_id: string; subscription_status: string | null }>(
			`SELECT c.transaction_id, s.status AS subscription_status
			   FROM paddle_checkouts c LEFT JOIN paddle_subscriptions s USING (transaction_id)
			   WHERE c.user_id = $1 AND (c.canceled_at IS NULL OR s.status <> 'canceled')
			   ORDER BY COALESCE(s.status <> 'canceled', false) DESC, c.created_at DESC LIMIT 1`,
			[userId]
		);
		let transactionId: string | undefined;
		if (previous && previous.subscription_status === null) {
			const previousId = previous.transaction_id;
			if (!validPaddleId(previousId, 'txn')) throw new Error('Invalid stored Paddle transaction');
			const transaction = await paddleApi<{ status: string; items?: { price: { id: string } }[] }>(
				config,
				`/transactions/${previousId}`
			);
			if (['draft', 'ready'].includes(transaction.status)) {
				if (config.previousPriceId && transaction.items?.some(({ price }) => price.id === config.previousPriceId)) {
					await paddleApi(config, `/transactions/${previousId}`, {
						status: 'canceled'
					}, 'PATCH');
					await client.query(
						'UPDATE paddle_checkouts SET canceled_at = now() WHERE transaction_id = $1',
						[previousId]
					);
				} else {
					transactionId = previousId;
				}
			} else if (transaction.status === 'canceled') {
				await client.query(
					'UPDATE paddle_checkouts SET canceled_at = now() WHERE transaction_id = $1',
					[previousId]
				);
			} else {
				await client.query('ROLLBACK');
				return json({ error: 'Your previous checkout is still being processed.' }, { status: 409 });
			}
		}
		if (previous?.subscription_status && previous.subscription_status !== 'canceled') {
			await client.query('ROLLBACK');
			return json(
				{ code: 'subscription_exists', error: 'An existing subscription is linked to this account.' },
				{ status: 409 }
			);
		}

		if (!transactionId) {
			const transaction = await paddleApi<{ id: string; checkout?: { url: string } }>(
				config,
				'/transactions',
				{
					items: [{ price_id: config.priceId, quantity: 1 }],
					collection_mode: 'automatic'
				}
			);
			if (!validPaddleId(transaction.id, 'txn')) throw new Error('Invalid Paddle transaction');
			const hosted = new URL(transaction.checkout?.url || '');
			if (
				hosted.origin !== config.checkout.origin ||
				hosted.pathname !== config.checkout.pathname ||
				hosted.username ||
				hosted.password ||
				hosted.searchParams.get('_ptxn') !== transaction.id
			)
				throw new Error('Paddle default checkout link does not match this deployment');
			transactionId = transaction.id;
			await client.query('INSERT INTO paddle_checkouts (user_id, transaction_id) VALUES ($1, $2)', [
				userId,
				transactionId
			]);
		}
		await client.query('COMMIT');

		const checkout = new URL(config.checkout);
		checkout.searchParams.set('_ptxn', transactionId);
		return json({ url: checkout.href, transactionId, clientToken: config.clientToken, sandbox: config.sandbox });
	} catch {
		await client.query('ROLLBACK');
		return json({ error: 'Could not open checkout. Try again later.' }, { status: 502 });
	} finally {
		client.release();
	}
};

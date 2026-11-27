import { json } from '@sveltejs/kit';
import { paddleApi, paddleConfig, paddleSubscription, validPaddleId } from '$lib/server/paddle-billing';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) return json({ error: 'Unauthorized' }, { status: 401 });
	const config = paddleConfig();
	if (!config || config.checkout.origin !== url.origin)
		return json({ error: 'Billing is unavailable.' }, { status: 503 });
	const subscription = await paddleSubscription(locals.user.user_id);
	if (!subscription || !['active', 'past_due'].includes(subscription.status) ||
		!validPaddleId(subscription.subscription_id, 'sub'))
		return json({ error: 'Payment details are unavailable for this subscription.' }, { status: 409 });

	try {
		const transaction = await paddleApi<{ id: string; subscription_id: string }>(
			config,
			`/subscriptions/${subscription.subscription_id}/update-payment-method-transaction`
		);
		if (!validPaddleId(transaction.id, 'txn') || transaction.subscription_id !== subscription.subscription_id)
			throw new Error('Unexpected payment method transaction');
		return json({
			transactionId: transaction.id,
			clientToken: config.clientToken,
			sandbox: config.sandbox
		});
	} catch {
		return json({ error: 'Could not open payment details. Try again or use the Paddle portal.' }, { status: 502 });
	}
};

import { error, redirect } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { paddleConfig, validPaddleId } from '$lib/server/paddle-billing';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) redirect(303, '/login?returnTo=%2Fsettings');
	const config = paddleConfig();
	const id = url.searchParams.get('_ptxn');
	if (!config || url.origin !== config.checkout.origin || !validPaddleId(id, 'txn')) {
		error(404, 'Checkout unavailable');
	}
	const owned = await db.query(
		'SELECT 1 FROM paddle_checkouts WHERE user_id = $1 AND transaction_id = $2',
		[locals.user.user_id, id]
	);
	if (!owned.length) error(404, 'Checkout unavailable');
	return { clientToken: config.clientToken, sandbox: config.sandbox, transactionId: id };
};

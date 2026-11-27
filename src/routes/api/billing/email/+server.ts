import { json } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { paddleConfig } from '$lib/server/paddle-billing';
import type { RequestHandler } from './$types';

export const PUT: RequestHandler = async ({ locals, request, url }) => {
	if (!locals.user) return json({ error: 'Unauthorized' }, { status: 401 });
	if (paddleConfig()?.checkout.origin !== url.origin)
		return json({ error: 'Billing is unavailable.' }, { status: 503 });

	const body = await request.json().catch(() => null);
	const email = typeof body?.email === 'string' ? body.email.trim() : '';
	if (body?.email !== null && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
		return json({ error: 'Enter a valid billing email.' }, { status: 400 });
	const [account] = await db.query<{ billing_email: string }>(
		'UPDATE users SET billing_email = $1 WHERE user_id = $2 RETURNING COALESCE(billing_email, trim(email)) AS billing_email',
		[email || null, locals.user.user_id]
	);
	if (!account) return json({ error: 'Account not found.' }, { status: 404 });
	return json({ email: account.billing_email });
};

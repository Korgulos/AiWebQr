import { randomBytes } from 'node:crypto';
import { json } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import {
	domainSetupEnabled,
	normalizeDomain,
	ownedDomain,
	verifyDomain
} from '$lib/server/qr-domains';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) return json({ error: 'Unauthorized' }, { status: 401 });
	if (!domainSetupEnabled())
		return json({ error: 'Custom domain setup is unavailable.' }, { status: 503 });
	const userId = locals.user.user_id;
	const [account] = await db.query<{ subscription: boolean | null }>(
		'SELECT subscription FROM users WHERE user_id = $1',
		[userId]
	);
	if (!account?.subscription)
		return json({ error: 'Custom QR domains require Pro.' }, { status: 403 });

	const input = await request.json().catch(() => null);
	if (input?.action === 'register') {
		const hostname = normalizeDomain(input.hostname);
		if (!hostname)
			return json(
				{ error: 'Enter a public domain name, for example qr.example.com.' },
				{ status: 400 }
			);
		const rows = await db.query(
			`INSERT INTO custom_qr_domains (user_id, hostname, challenge) VALUES ($1, $2, $3)
			 ON CONFLICT (user_id) DO UPDATE SET hostname = EXCLUDED.hostname, challenge = EXCLUDED.challenge
			 WHERE custom_qr_domains.verified_at IS NULL RETURNING hostname`,
			[userId, hostname, randomBytes(24).toString('hex')]
		);
		if (!rows.length)
			return json({ error: 'Your account already has a verified QR domain.' }, { status: 409 });
		return json({ success: true });
	}

	if (input?.action !== 'verify') return json({ error: 'Invalid domain action.' }, { status: 400 });
	const domain = await ownedDomain(userId);
	if (!domain) return json({ error: 'Register a domain first.' }, { status: 400 });
	if (domain.verified) return json({ success: true });
	try {
		const verified = await verifyDomain(domain.hostname, domain.challenge);
		if (verified !== 'verified')
			return json(
				{
					error:
						verified === 'txt'
							? 'The DNS TXT record has not been found yet.'
							: 'Add the domain to the Vercel project and complete its DNS setup first.'
				},
				{ status: 409 }
			);
	} catch {
		return json(
			{ error: 'Could not check Vercel domain setup. Try again later.' },
			{ status: 502 }
		);
	}
	try {
		const rows = await db.query(
			`UPDATE custom_qr_domains SET verified_at = now()
		   WHERE user_id = $1 AND hostname = $2 AND challenge = $3
		     AND EXISTS (SELECT 1 FROM users WHERE user_id = $1 AND subscription)
		   RETURNING hostname`,
			[userId, domain.hostname, domain.challenge]
		);
		return rows.length
			? json({ success: true })
			: json({ error: 'Domain setup changed. Reload and try again.' }, { status: 409 });
	} catch (error) {
		if (!(error && typeof error === 'object' && 'code' in error && error.code === '23505'))
			throw error;
		return json({ error: 'This domain is already verified by another account.' }, { status: 409 });
	}
};

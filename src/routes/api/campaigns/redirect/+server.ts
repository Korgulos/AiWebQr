import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { db } from '$lib/server/db';
import { primaryOrigin } from '$lib/server/qr-domains';
import { env } from '$env/dynamic/private';
import { collectScan } from '$lib/server/scan-analytics';
import { recordScan } from '$lib/server/scan-storage';

function continuePage(destination: URL, head: boolean) {
	const escapeHtml = (value: string) =>
		value
			.replaceAll('&', '&amp;')
			.replaceAll('"', '&quot;')
			.replaceAll('<', '&lt;')
			.replaceAll('>', '&gt;');

	return new Response(
		head
			? null
			: `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>Continue to destination | QR Gen Me</title>
	<style>
		:root { color-scheme: light dark; font-family: system-ui, sans-serif; }
		body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 1.25rem; box-sizing: border-box; }
		main { max-width: 28rem; width: 100%; box-sizing: border-box; border: 1px solid GrayText; border-radius: 1rem; padding: 2rem; }
		h1 { margin: 0 0 1rem; font-size: 1.5rem; }
		p { overflow-wrap: anywhere; }
		a { display: inline-block; background: #4338ca; color: white; padding: .75rem 1.25rem; border-radius: .5rem; font-weight: 600; }
		a:focus-visible { outline: 2px solid currentColor; outline-offset: 4px; }
		footer { margin-top: 1.5rem; font-size: .9rem; }
	</style>
</head>
<body>
	<main>
		<h1>Continue to destination</h1>
		<p>${escapeHtml(destination.host)}</p>
		<a href="${escapeHtml(destination.href)}" rel="noreferrer">Continue</a>
		<footer>Powered by QR Gen Me</footer>
	</main>
</body>
</html>`,
		{
			headers: {
				'Content-Type': 'text/html; charset=utf-8',
				'Cache-Control': 'no-store',
				'Referrer-Policy': 'no-referrer',
				'X-Robots-Tag': 'noindex, nofollow',
				'Content-Security-Policy':
					"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"
			}
		}
	);
}

export const GET: RequestHandler = async ({ url, request, getClientAddress, locals }) => {
	const token = url.searchParams.get('token');
	if (!token || !/^[A-Za-z0-9_-]{10,64}$/.test(token))
		return json({ error: 'Campaign not found' }, { status: 404 });

	try {
		// Get campaign and associated backlink
		const campaigns = await db.query<{
			campaign_id: number;
			backlink_id: number;
			destination_url: string;
			purpose: string;
			slug: string;
			subscription: boolean | null;
		}>(
			`SELECT c.campaign_id, c.backlink_id, c.purpose, b.slug, b.destination_url, u.subscription
             FROM campaigns c
             JOIN backlinks b ON c.backlink_id = b.backlink_id
             JOIN users u ON u.user_id = c.user_id
             WHERE b.slug = $1 AND b.user_id = c.user_id
             AND c.status = 'active' AND c.purpose IN ('url','pdf','mp3','gallery') AND b.is_active = true
             AND (b.expiration_date IS NULL OR b.expiration_date > now())
             AND ($2::int IS NULL OR c.user_id = $2)`,
			[token, locals?.qrDomainOwner ?? null]
		);

		if (campaigns.length === 0) {
			return json({ error: 'Campaign not found' }, { status: 404 });
		}

		const campaign = campaigns[0];

		let destination: URL;
		try {
			destination = ['pdf', 'mp3', 'gallery'].includes(campaign.purpose)
				? new URL(`/view/${campaign.slug}`, locals?.qrDomainOwner ? primaryOrigin()! : url.origin)
				: new URL(campaign.destination_url);
			if (
				!['https:', 'http:'].includes(destination.protocol) ||
				destination.username ||
				destination.password
			)
				throw new Error();
			if (
				destination.pathname === '/api/campaigns/redirect' &&
				(destination.origin === url.origin || destination.origin === primaryOrigin()?.origin)
			)
				throw new Error();
		} catch {
			return json({ error: 'This campaign needs a valid destination URL' }, { status: 410 });
		}

		// A metrics failure must never prevent a valid destination from opening.
		if (request.method === 'GET' && env.ANALYTICS_SECRET) {
			try {
				await recordScan(
					collectScan(request, getClientAddress(), env.ANALYTICS_SECRET, campaign.campaign_id),
					campaign.backlink_id
				);
			} catch {
				console.error('Campaign analytics write failed');
			}
		}

		if (campaign.subscription !== true) return continuePage(destination, request.method === 'HEAD');

		return new Response(null, {
			status: 302,
			headers: {
				Location: destination.href,
				'Cache-Control': 'no-store'
			}
		});
	} catch (error) {
		console.error('Campaign redirect error:', error);
		return json({ error: 'Internal server error' }, { status: 500 });
	}
};

// SvelteKit delegates HEAD to GET; method guard above prevents scan counting.

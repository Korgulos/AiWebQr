import { json, type Handle } from '@sveltejs/kit';
import { db, users } from './db';
import { isBrandedHost } from './qr-domains';
import { readSession, sessionCookie } from './session';

export const handle: Handle = async ({ event, resolve }) => {
	if (isBrandedHost(event.url.hostname)) {
		if (
			event.url.protocol !== 'https:' ||
			event.url.pathname !== '/api/campaigns/redirect' ||
			!['GET', 'HEAD'].includes(event.request.method)
		)
			return json({ error: 'Not found' }, { status: 404 });

		const [domain] = await db.query<{ user_id: number }>(
			'SELECT user_id FROM custom_qr_domains WHERE hostname = $1 AND verified_at IS NOT NULL',
			[event.url.hostname]
		);
		if (!domain) return json({ error: 'Not found' }, { status: 404 });
		event.locals.qrDomainOwner = domain.user_id;
		event.locals.user = null;
	} else {
		const origin = event.request.headers.get('origin');
		if (
			!['GET', 'HEAD', 'OPTIONS'].includes(event.request.method) &&
			origin &&
			origin !== event.url.origin
		) {
			return json({ error: 'Cross-origin requests are not allowed' }, { status: 403 });
		}
		const token = event.cookies.get(sessionCookie);
		event.locals.user = token ? readSession(token) : null;
		if (event.locals.user) {
			const profile = await users.findById(event.locals.user.user_id);
			const session = readSession(token!);
			if (!profile || (profile.session_version || 0) !== (session?.session_version || 0)) {
				event.locals.user = null;
				event.cookies.delete(sessionCookie, { path: '/' });
			}
		}
	}
	const response = await resolve(event);
	if (event.url.pathname.startsWith('/api/') || event.locals.user) {
		response.headers.set('Cache-Control', 'private, no-store');
	}
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('X-Frame-Options', 'DENY');
	return response;
};

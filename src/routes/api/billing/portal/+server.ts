import { json } from '@sveltejs/kit';
import { paddleApi, paddleConfig, paddleCustomer, validPaddleId } from '$lib/server/paddle-billing';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, url: requestUrl }) => {
	if (!locals.user) return json({ error: 'Unauthorized' }, { status: 401 });
	const config = paddleConfig();
	if (!config) return json({ error: 'Billing is unavailable.' }, { status: 503 });
	const customer = await paddleCustomer(locals.user.user_id);
	if (!validPaddleId(customer, 'ctm'))
		return json({ error: 'Billing account not found.' }, { status: 404 });
	try {
		const session = await paddleApi<{ urls: { general: { overview: string } } }>(
			config,
			`/customers/${customer}/portal-sessions`,
			{}
		);
		const url = new URL(session.urls.general.overview);
		if (
			url.protocol !== 'https:' ||
			url.username ||
			url.password ||
			url.port ||
			![
				'customer-portal.paddle.com',
				'sandbox-customer-portal.paddle.com',
				'sandbox.customer-portal.paddle.com'
			].includes(url.hostname)
		)
			throw new Error('Invalid Paddle portal URL');
		if (requestUrl.searchParams.get('open') === 'tab') {
			return new Response(null, {
				status: 303,
				headers: { location: url.href, 'cache-control': 'no-store' }
			});
		}
		return json({ url: url.href }, { headers: { 'cache-control': 'no-store' } });
	} catch {
		return json({ error: 'Could not open the billing portal.' }, { status: 502 });
	}
};

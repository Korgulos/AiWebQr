import { json } from '@sveltejs/kit';
import { db, users } from '$lib/server/db';
import { validPublicId } from '$lib/server/public-ids';
import { safeTimeZone } from '$lib/server/time-zone';
import { analyticsDays, dailyActivity } from '$lib/server/workspace-analytics';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url, cookies }) => {
	const account = locals.user;
	if (!account) return json({ error: 'Unauthorized' }, { status: 401 });
	const user = await users.findById(account.user_id);
	if (user?.subscription !== true) {
		return json({ error: 'CSV export requires Pro.' }, { status: 403 });
	}

	const campaign = url.searchParams.get('campaign') || '';
	if (campaign) {
		if (!validPublicId(campaign)) return json({ error: 'Invalid campaign ID' }, { status: 400 });
		const owned = await db.query('SELECT 1 FROM campaigns WHERE user_id = $1 AND public_id = $2', [
			account.user_id,
			campaign
		]);
		if (!owned.length) return json({ error: 'Campaign not found' }, { status: 404 });
	}

	const days = analyticsDays(url.searchParams.get('days'), true);
	const daily = await dailyActivity(
		account.user_id,
		safeTimeZone(cookies.get('qr_timezone')),
		days,
		campaign
	);
	const csv = [
		'date,link_openings,daily_visitor_estimate,bots_and_previews',
		...daily.map(({ day, total, visitors, bots }) => [day, total, visitors, bots].join(','))
	].join('\r\n');

	return new Response(csv + '\r\n', {
		headers: {
			'Content-Type': 'text/csv; charset=utf-8',
			'Content-Disposition': 'attachment; filename="qr-analytics.csv"',
			'Cache-Control': 'private, no-store'
		}
	});
};

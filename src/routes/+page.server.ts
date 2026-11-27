import { safeTimeZone } from '$lib/server/time-zone';
import { db } from '$lib/server/db';
import { analyticsDays, dailyActivity, deviceActivity } from '$lib/server/workspace-analytics';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent, setHeaders, locals, cookies, url }) => {
	const section = url.searchParams.get('view');
	const view = section === 'statistics' || section === 'archive' ? section : 'library';
	const { user } = await parent();
	const account = locals.user;
	if (!user || !account) return { view, library: null, analytics: null };

	setHeaders({ 'Cache-Control': 'private, no-store' });
	const timeZone = safeTimeZone(cookies.get('qr_timezone'));
	try {
		if (view !== 'statistics') {
			const library = await db.query<{
				id: string;
				title: string;
				description: string | null;
				status: string;
				purpose: string | null;
				created_at: string;
				qr_payload: string | null;
				public_token: string | null;
				link_available: boolean;
				openings: number;
				folder_id: string | null;
			}>(
				`SELECT c.public_id AS id, c.title, c.description, CASE WHEN c.status IN ('active', 'archived') THEN c.status ELSE 'paused' END AS status,
				        c.purpose, c.created_at, c.folder_id,
				        c.qr_payload, b.slug AS public_token,
				        coalesce(c.status = 'active' AND c.purpose IN ('url', 'pdf', 'mp3', 'gallery')
				          AND b.is_active
				          AND (b.expiration_date IS NULL OR b.expiration_date > now()), false) AS link_available,
				        activity.openings
				   FROM campaigns c LEFT JOIN backlinks b
				     ON b.backlink_id = c.backlink_id AND b.user_id = c.user_id
				   CROSS JOIN LATERAL (
				     SELECT count(*)::int AS openings FROM scan_events s
				      WHERE s.campaign_id = c.campaign_id
				        AND s.occurred_at >= (((now() AT TIME ZONE $3)::date - 29)::timestamp AT TIME ZONE $3)
				        AND s.occurred_at < (((now() AT TIME ZONE $3)::date + 1)::timestamp AT TIME ZONE $3)
				   ) activity
				  WHERE c.user_id = $1 AND (c.status IS NOT DISTINCT FROM 'archived') = $2
				  ORDER BY c.created_at DESC, c.campaign_id DESC`,
				[account.user_id, view === 'archive', timeZone]
			);
			const folders = await db.query<{ id: string; name: string }>(
				'SELECT folder_id AS id, name FROM campaign_folders WHERE user_id = $1 ORDER BY lower(name), folder_id',
				[account.user_id]
			);
			return { view, library, folders, analytics: null };
		}

		const pro = user.subscription === true;
		const days = analyticsDays(url.searchParams.get('days'), pro);
		const requestedCampaign = url.searchParams.get('campaign');
		const campaigns = await db.query<{ id: string; title: string }>(
			'SELECT public_id AS id, title FROM campaigns WHERE user_id = $1 ORDER BY title, public_id',
			[account.user_id]
		);
		const campaign = campaigns.find(({ id }) => id === requestedCampaign)?.id ?? '';
		const [daily, devices] = await Promise.all([
			dailyActivity(account.user_id, timeZone, days, campaign),
			pro ? deviceActivity(account.user_id, timeZone, days, campaign) : Promise.resolve([])
		]);
		return { view, library: null, analytics: { daily, campaigns, days, campaign, devices, pro } };
	} catch {
		console.error('Unable to load QR workspace', view);
		return { view, library: null, analytics: null };
	}
};

import { db } from './db';

const scanScope = `FROM scan_events s JOIN campaigns c ON c.campaign_id = s.campaign_id
			     WHERE c.user_id = $1 AND ($4::uuid IS NULL OR c.public_id = $4)
			       AND s.occurred_at >= (((now() AT TIME ZONE $2)::date - ($3::int - 1))::timestamp AT TIME ZONE $2)
			       AND s.occurred_at < (((now() AT TIME ZONE $2)::date + 1)::timestamp AT TIME ZONE $2)`;

export function analyticsDays(requested: string | null, pro: boolean) {
	if (requested === '7') return 7;
	if (requested === '365' && pro) return 365;
	return 30;
}

export function dailyActivity(userId: number, timeZone: string, days: number, campaign: string) {
	return db.query<{ day: string; total: number; visitors: number; bots: number }>(
		`WITH days AS (
			    SELECT (now() AT TIME ZONE $2)::date - offset_days AS day
			      FROM generate_series(0, $3::int - 1) AS dates(offset_days)
			  ), events AS (
			    SELECT (s.occurred_at AT TIME ZONE $2)::date AS day,
			           count(*)::int AS total,
			           count(DISTINCT (s.campaign_id, s.visitor_hash))
			             FILTER (WHERE NOT s.is_bot AND s.visitor_hash IS NOT NULL)::int AS visitors,
			           count(*) FILTER (WHERE s.is_bot)::int AS bots
			      ${scanScope}
			     GROUP BY 1
			  )
			  SELECT days.day::text AS day, coalesce(events.total, 0) AS total,
			         coalesce(events.visitors, 0) AS visitors, coalesce(events.bots, 0) AS bots
			    FROM days LEFT JOIN events USING (day) ORDER BY days.day`,
		[userId, timeZone, days, campaign || null]
	);
}

export function deviceActivity(userId: number, timeZone: string, days: number, campaign: string) {
	return db.query<{ device: string; total: number }>(
		`SELECT coalesce(s.device_type, 'unknown') AS device, count(*)::int AS total
		  ${scanScope} AND NOT s.is_bot
		  GROUP BY 1 ORDER BY total DESC, device`,
		[userId, timeZone, days, campaign || null]
	);
}

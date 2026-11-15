import { createHmac, randomInt } from 'node:crypto';
import { db } from '$lib/server/db';

const windowSeconds = 15 * 60;
const accountLimit = 20;
const addressLimit = 60;

export async function loginRetryAfter(email: string, address: string, secret: string) {
	const key = (scope: string, value: string) =>
		createHmac('sha256', secret).update(`login-rate-limit:${scope}:${value}`).digest('hex');
	const accountKey = key('account', email.trim().toLowerCase());
	const addressKey = key('address', address);

	const [result] = await db.query<{ retry_after: number }>(
		`WITH recorded AS (
			INSERT INTO login_rate_limits AS limits (key, attempts, expires_at)
			SELECT key, 1, now() + make_interval(secs => $3)
			FROM unnest(ARRAY[$1::text, $2::text]) AS keys(key)
			ORDER BY key
			ON CONFLICT (key) DO UPDATE SET
				attempts = CASE WHEN limits.expires_at <= now() THEN 1
					ELSE least(limits.attempts + 1, $5::int + 1) END,
				expires_at = CASE WHEN limits.expires_at <= now() THEN excluded.expires_at
					ELSE limits.expires_at END
			RETURNING key, attempts, expires_at
		)
		SELECT coalesce(max(ceil(extract(epoch FROM expires_at - now()))) FILTER (
			WHERE attempts > CASE WHEN key = $1 THEN $4::int ELSE $5::int END
		), 0)::int AS retry_after FROM recorded`,
		[accountKey, addressKey, windowSeconds, accountLimit, addressLimit]
	);
	// Run cleanup in its own transaction so it does not hold locks while recording attempts.
	if (randomInt(50) === 0) {
		await db
			.query(
				`DELETE FROM login_rate_limits WHERE key IN (
				SELECT key FROM login_rate_limits WHERE expires_at <= now()
				ORDER BY expires_at LIMIT 200 FOR UPDATE SKIP LOCKED
			)`
			)
			.catch((error) => console.error('Login rate limit cleanup failed:', error));
	}

	return result.retry_after;
}

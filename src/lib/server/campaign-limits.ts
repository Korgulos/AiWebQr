import type { db } from './db';

type Client = Awaited<ReturnType<typeof db.getClient>>;

export function activeCampaignLimit(subscription: boolean | null | undefined) {
	return subscription ? 100 : 3;
}

// Active campaign writes must lock the account before locking any campaign rows.
export async function lockCampaignSubscription(client: Client, userId: number) {
	const { rows } = await client.query<{ subscription: boolean | null }>(
		'SELECT subscription FROM users WHERE user_id = $1 FOR NO KEY UPDATE',
		[userId]
	);
	return rows[0]?.subscription === true;
}

export async function lockCampaignLimit(client: Client, userId: number) {
	return activeCampaignLimit(await lockCampaignSubscription(client, userId));
}

export async function countActiveCampaigns(client: Client, userId: number) {
	const { rows } = await client.query<{ active: number }>(
		"SELECT count(*)::int AS active FROM campaigns WHERE user_id = $1 AND status = 'active'",
		[userId]
	);
	return rows[0].active;
}

export async function campaignLimitReached(client: Client, userId: number, limit: number) {
	return (await countActiveCampaigns(client, userId)) >= limit;
}

export function campaignLimitMessage(limit: number) {
	return `Your plan allows ${limit} active campaigns. Pause or archive a campaign to free up a spot.`;
}

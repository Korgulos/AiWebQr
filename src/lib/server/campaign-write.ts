import { randomBytes } from 'node:crypto';
import type { db } from './db';

type Client = Awaited<ReturnType<typeof db.getClient>>;

export function validCampaignDetails(title: unknown, description: unknown) {
	return (
		typeof title === 'string' &&
		typeof description === 'string' &&
		!!title.trim() &&
		title.length <= 200 &&
		description.length <= 5000 &&
		!title.includes('\0') &&
		!description.includes('\0')
	);
}

export function campaignDestination(destination: string | null, origin: string) {
	let url: URL;
	try {
		url = new URL(destination || origin);
	} catch {
		throw new Error('Enter a valid destination URL beginning with https:// or http://');
	}
	if (
		!['https:', 'http:'].includes(url.protocol) ||
		url.username ||
		url.password ||
		(url.origin === origin && url.pathname === '/api/campaigns/redirect')
	)
		throw new Error('Enter a valid destination URL beginning with https:// or http://');
	if (url.href.length > 1024)
		throw new Error('The normalized destination URL must be at most 1,024 characters.');
	return url.href;
}

export async function insertCampaignBacklink(client: Client, userId: number, destination: string) {
	const slug = randomBytes(18).toString('base64url');
	const { rows } = await client.query<{ backlink_id: number }>(
		'INSERT INTO backlinks(user_id,destination_url,slug,is_active) VALUES($1,$2,$3,true) RETURNING backlink_id',
		[userId, destination, slug]
	);
	return { backlink_id: rows[0].backlink_id, slug };
}

export function insertCampaign(
	client: Client,
	params: [number, string, string, number, string, string | null, string, string],
	folder: string | null = null
) {
	return client.query(
		'INSERT INTO campaigns(user_id,title,description,backlink_id,purpose,qr_payload,content_data,status,folder_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',
		[...params, folder]
	);
}

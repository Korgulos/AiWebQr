import { json } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { validPublicId } from '$lib/server/public-ids';
import type { RequestHandler } from './$types';

async function requirePro(userId: number) {
	const [account] = await db.query<{ subscription: boolean | null }>(
		'SELECT subscription FROM users WHERE user_id = $1',
		[userId]
	);
	if (!account?.subscription)
		return json({ error: 'Managing folders requires Pro.' }, { status: 403 });
}

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) return json({ error: 'Unauthorized' }, { status: 401 });
	const userId = locals.user.user_id;
	const denied = await requirePro(userId);
	if (denied) return denied;

	const input = await request.json().catch(() => null);
	const name = typeof input?.name === 'string' ? input.name.trim() : '';
	if (!name || name.length > 60 || name.includes('\0')) {
		return json({ error: 'Enter a folder name of up to 60 characters.' }, { status: 400 });
	}
	const [folder] = await db.query<{ id: string }>(
		`INSERT INTO campaign_folders (user_id, name) VALUES ($1, $2)
		 ON CONFLICT (user_id, lower(name)) DO NOTHING RETURNING folder_id AS id`,
		[userId, name]
	);
	return folder
		? json({ id: folder.id }, { status: 201 })
		: json({ error: 'A folder with this name already exists.' }, { status: 409 });
};

export const PATCH: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) return json({ error: 'Unauthorized' }, { status: 401 });
	const userId = locals.user.user_id;
	const denied = await requirePro(userId);
	if (denied) return denied;

	const input = await request.json().catch(() => null);
	const { campaign, folder } = input ?? {};
	if (!validPublicId(campaign) || (folder !== null && !validPublicId(folder))) {
		return json({ error: 'Invalid campaign or folder.' }, { status: 400 });
	}
	try {
		const rows = await db.query(
			`UPDATE campaigns c SET folder_id = $3
			   WHERE c.user_id = $1 AND c.public_id = $2
			     AND ($3::uuid IS NULL OR EXISTS (
			       SELECT 1 FROM campaign_folders f WHERE f.user_id = $1 AND f.folder_id = $3
			     ))
			   RETURNING c.public_id`,
			[userId, campaign, folder]
		);
		if (rows.length) return json({ success: true });
	} catch (error) {
		// The folder may have been removed concurrently after the ownership check.
		if (!(error && typeof error === 'object' && 'code' in error && error.code === '23503'))
			throw error;
	}
	return json({ error: 'Campaign or folder not found.' }, { status: 404 });
};

export const DELETE: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) return json({ error: 'Unauthorized' }, { status: 401 });
	const userId = locals.user.user_id;
	const denied = await requirePro(userId);
	if (denied) return denied;

	const folder = url.searchParams.get('id');
	if (!validPublicId(folder)) return json({ error: 'Invalid folder.' }, { status: 400 });
	const rows = await db.query(
		'DELETE FROM campaign_folders WHERE user_id = $1 AND folder_id = $2 RETURNING folder_id',
		[userId, folder]
	);
	return rows.length
		? new Response(null, { status: 204 })
		: json({ error: 'Folder not found.' }, { status: 404 });
};

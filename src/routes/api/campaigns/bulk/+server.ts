import { json } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { validPublicId } from '$lib/server/public-ids';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) return json({ error: 'Unauthorized' }, { status: 401 });
	const input = await request.json().catch(() => null);
	const { action, campaigns, folder } = input ?? {};
	if (
		!Array.isArray(campaigns) ||
		campaigns.length < 1 ||
		campaigns.length > 48 ||
		!campaigns.every(validPublicId) ||
		new Set(campaigns.map((id) => id.toLowerCase())).size !== campaigns.length ||
		!['move', 'archive', 'restore'].includes(action) ||
		(action === 'move' && folder !== null && !validPublicId(folder))
	) {
		return json({ error: 'Invalid campaign selection or action.' }, { status: 400 });
	}

	const userId = locals.user.user_id;
	const client = await db.getClient();
	try {
		await client.query('BEGIN');
		const {
			rows: [account]
		} = await client.query<{ subscription: boolean | null }>(
			'SELECT subscription FROM users WHERE user_id = $1 FOR NO KEY UPDATE',
			[userId]
		);
		if (!account?.subscription) {
			await client.query('ROLLBACK');
			return json({ error: 'Bulk actions require Pro.' }, { status: 403 });
		}

		if (action === 'move' && folder !== null) {
			const owned = await client.query(
				'SELECT 1 FROM campaign_folders WHERE user_id = $1 AND folder_id = $2 FOR KEY SHARE',
				[userId, folder]
			);
			if (!owned.rows.length) {
				await client.query('ROLLBACK');
				return json({ error: 'Folder not found.' }, { status: 404 });
			}
		}

		const archived = action === 'restore';
		const eligible = await client.query(
			`SELECT public_id FROM campaigns
			   WHERE user_id = $1 AND public_id = ANY($2::uuid[])
			     AND ($3 OR (status IS NOT DISTINCT FROM 'archived') = $4)
			   ORDER BY public_id FOR UPDATE`,
			[userId, campaigns, action === 'move', archived]
		);
		if (eligible.rows.length !== campaigns.length) {
			await client.query('ROLLBACK');
			return json(
				{ error: 'Some selected campaigns are no longer available for this action.' },
				{ status: 409 }
			);
		}

		const column = action === 'move' ? 'folder_id' : 'status';
		const value = action === 'move' ? folder : archived ? 'paused' : 'archived';
		await client.query(
			`UPDATE campaigns SET ${column} = $3, updated_at = now()
			   WHERE user_id = $1 AND public_id = ANY($2::uuid[])`,
			[userId, campaigns, value]
		);
		await client.query('COMMIT');
		return json({ updated: campaigns.length });
	} catch (error) {
		await client.query('ROLLBACK');
		console.error('Could not apply bulk campaign action');
		return json({ error: 'Could not update selected campaigns.' }, { status: 500 });
	} finally {
		client.release();
	}
};

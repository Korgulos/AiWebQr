import { json } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { validPublicId } from '$lib/server/public-ids';
import { parseQRStyle, type QRStylePreset } from '$lib/qr-style-preset';
import type { RequestHandler } from './$types';

const privateHeaders = { 'Cache-Control': 'private, no-store' };
const maxPresets = 40;

async function access(userId: number | undefined) {
	if (!userId) return json({ error: 'Unauthorized' }, { status: 401 });
	const [account] = await db.query<{ subscription: boolean }>(
		'SELECT subscription FROM users WHERE user_id = $1',
		[userId]
	);
	if (!account?.subscription)
		return json({ error: 'Saved QR styles require Pro.' }, { status: 403 });
}

export const GET: RequestHandler = async ({ locals }) => {
	const userId = locals.user?.user_id;
	const denied = await access(userId);
	if (denied) return denied;
	const styles = await db.query<QRStylePreset>(
		'SELECT preset_id AS id, name, design FROM qr_style_presets WHERE user_id = $1 ORDER BY created_at DESC, preset_id',
		[userId]
	);
	return json({ styles }, { headers: privateHeaders });
};

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) return json({ error: 'Unauthorized' }, { status: 401 });
	const userId = locals.user.user_id;
	const raw = await request.text();
	if (raw.length > 8192) return json({ error: 'QR style is too large.' }, { status: 413 });
	let payload;
	try {
		payload = JSON.parse(raw);
	} catch {
		return json({ error: 'Invalid QR style.' }, { status: 400 });
	}
	const name = typeof payload?.name === 'string' ? payload.name.trim() : '';
	const design = parseQRStyle(payload?.design);
	if (!name || name.length > 60 || name.includes('\0') || !design) {
		return json({ error: 'Enter a style name and valid QR design.' }, { status: 400 });
	}

	const client = await db.getClient();
	try {
		await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
		const {
			rows: [account]
		} = await client.query<{ subscription: boolean }>(
			'SELECT subscription FROM users WHERE user_id = $1 FOR NO KEY UPDATE',
			[userId]
		);
		if (!account?.subscription) {
			await client.query('ROLLBACK');
			return json({ error: 'Saved QR styles require Pro.' }, { status: 403 });
		}
		const {
			rows: [usage]
		} = await client.query<{ total: number }>(
			'SELECT count(*)::int AS total FROM qr_style_presets WHERE user_id = $1',
			[userId]
		);
		if (usage.total >= maxPresets) {
			await client.query('ROLLBACK');
			return json({ error: `You can save up to ${maxPresets} QR styles.` }, { status: 409 });
		}
		const {
			rows: [style]
		} = await client.query<QRStylePreset>(
			`INSERT INTO qr_style_presets (user_id, name, design) VALUES ($1, $2, $3)
			 ON CONFLICT (user_id, lower(name)) DO NOTHING RETURNING preset_id AS id, name, design`,
			[userId, name, JSON.stringify(design)]
		);
		await client.query('COMMIT');
		return style
			? json({ style }, { status: 201, headers: privateHeaders })
			: json({ error: 'A QR style with this name already exists.' }, { status: 409 });
	} catch (error) {
		await client.query('ROLLBACK');
		throw error;
	} finally {
		client.release();
	}
};

export const DELETE: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) return json({ error: 'Unauthorized' }, { status: 401 });
	const id = url.searchParams.get('id');
	if (!validPublicId(id)) return json({ error: 'Invalid QR style.' }, { status: 400 });
	const removed = await db.query(
		'DELETE FROM qr_style_presets WHERE user_id = $1 AND preset_id = $2 RETURNING preset_id',
		[locals.user.user_id, id]
	);
	return removed.length
		? new Response(null, { status: 204 })
		: json({ error: 'QR style not found.' }, { status: 404 });
};

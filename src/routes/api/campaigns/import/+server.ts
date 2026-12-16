import { createHash } from 'node:crypto';
import { json } from '@sveltejs/kit';
import { previewCampaignCsv, readCampaignCsv } from '$lib/server/campaign-csv';
import {
	campaignLimitMessage,
	countActiveCampaigns,
	lockCampaignSubscription,
	activeCampaignLimit
} from '$lib/server/campaign-limits';
import { insertCampaign, insertCampaignBacklink } from '$lib/server/campaign-write';
import { db } from '$lib/server/db';
import { validPublicId } from '$lib/server/public-ids';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request, url }) => {
	if (!locals.user) return json({ error: 'Unauthorized' }, { status: 401 });
	const userId = locals.user.user_id;
	const mode = url.searchParams.get('mode');
	const requestId = request.headers.get('Idempotency-Key');
	const folder = url.searchParams.get('folder');
	if (
		!['preview', 'create'].includes(mode ?? '') ||
		(mode === 'create' && !validPublicId(requestId)) ||
		(folder !== null && !validPublicId(folder))
	)
		return json({ error: 'Invalid CSV import request.' }, { status: 400 });

	let csv: string;
	let rows: ReturnType<typeof previewCampaignCsv>;
	try {
		csv = await readCampaignCsv(request);
		rows = previewCampaignCsv(csv, url.origin);
	} catch (error) {
		return json(
			{
				error:
					error instanceof Error && !(error instanceof TypeError)
						? error.message
						: 'Choose a UTF-8 CSV file.'
			},
			{ status: 400 }
		);
	}

	if (mode === 'preview') return json({ rows });
	const validRows = rows.filter((row) => row.destination !== undefined);
	if (!validRows.length)
		return json({ error: 'The CSV has no valid rows to create.' }, { status: 400 });

	const hash = createHash('sha256')
		.update(JSON.stringify([folder?.toLowerCase() ?? null, csv]))
		.digest('hex');
	let client: Awaited<ReturnType<typeof db.getClient>> | undefined;
	try {
		client = await db.getClient();
		await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
		const isPro = await lockCampaignSubscription(client, userId);
		const limit = activeCampaignLimit(isPro);
		const {
			rows: [receipt]
		} = await client.query(
			'SELECT request_hash, result FROM campaign_csv_imports WHERE user_id=$1 AND request_id=$2',
			[userId, requestId]
		);
		if (receipt) {
			await client.query('COMMIT');
			return receipt.request_hash === hash
				? json(receipt.result)
				: json(
						{ error: 'This import request was already used with another file or folder.' },
						{ status: 409 }
					);
		}
		if (folder !== null) {
			const owned =
				isPro &&
				(
					await client.query(
						'SELECT 1 FROM campaign_folders WHERE user_id=$1 AND folder_id=$2 FOR KEY SHARE',
						[userId, folder]
					)
				).rows.length > 0;
			if (!owned) {
				await client.query('ROLLBACK');
				return isPro
					? json({ error: 'Folder not found.' }, { status: 404 })
					: json({ error: 'Managing folders requires Pro.' }, { status: 403 });
			}
		}

		let available = limit - (await countActiveCampaigns(client, userId));
		const results: { line: number; id?: string; error?: string }[] = [];
		for (const row of rows) {
			if (row.destination === undefined || available <= 0) {
				results.push({ line: row.line, error: row.error ?? campaignLimitMessage(limit) });
				continue;
			}
			const { backlink_id } = await insertCampaignBacklink(client, userId, row.destination);
			const {
				rows: [campaign]
			} = await insertCampaign(
				client,
				[
					userId,
					row.title,
					row.description,
					backlink_id,
					'url',
					null,
					JSON.stringify({ values: { url: row.url } }),
					'active'
				],
				folder
			);
			results.push({ line: row.line, id: campaign.public_id });
			available--;
		}
		const result = { created: results.filter((row) => row.id).length, rows: results };
		await client.query(
			'INSERT INTO campaign_csv_imports(user_id, request_id, request_hash, result) VALUES($1,$2,$3,$4)',
			[userId, requestId, hash, JSON.stringify(result)]
		);
		await client.query('COMMIT');
		return json(result);
	} catch (error) {
		await client?.query('ROLLBACK').catch(() => {});
		console.error(
			'Could not import campaign CSV',
			error instanceof Error ? error.name : 'Unknown error'
		);
		return json(
			{ error: 'Could not confirm the import. Retry with the same file and folder.' },
			{ status: 500 }
		);
	} finally {
		client?.release();
	}
};

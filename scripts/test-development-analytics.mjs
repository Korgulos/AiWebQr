import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer, loadEnv } from 'vite';
import pg from 'pg';
const env = loadEnv('development', process.cwd(), '');
const pool = new pg.Pool({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 10000 });
const server = await createServer({
	server: { middlewareMode: true, hmr: false, ws: false },
	cacheDir: '/tmp/qr-development-analytics-cache'
});
let userId;
let quotaUserId;
try {
	const { db } = await server.ssrLoadModule('/src/lib/server/db.ts');
	db.query = async (sql, params) => (await pool.query(sql, params)).rows;
	db.getClient = () => pool.connect();
	const redirect = await server.ssrLoadModule('/src/routes/api/campaigns/redirect/+server.ts');
	const analytics = await server.ssrLoadModule('/src/routes/api/campaigns/analytics/+server.ts');
	const user = await pool.query(
		'INSERT INTO users(name,email,password,subscription) VALUES($1,$2,$3,true) RETURNING user_id',
		['Analytics test', `test-${randomUUID()}@example.invalid`, 'disabled-test-account']
	);
	userId = user.rows[0].user_id;
	const link = await pool.query(
		'INSERT INTO backlinks(user_id,destination_url,slug) VALUES($1,$2,$3) RETURNING backlink_id, slug',
		[userId, 'https://example.com/', randomUUID()]
	);
	const campaign = await pool.query(
		'INSERT INTO campaigns(user_id,title,backlink_id) VALUES($1,$2,$3) RETURNING campaign_id, public_id',
		[userId, 'Temporary integration test', link.rows[0].backlink_id]
	);
	const id = campaign.rows[0].campaign_id;
	const publicId = campaign.rows[0].public_id;
	const home = await server.ssrLoadModule('/src/routes/+page.server.ts');
	const homeEvent = (owner, query = '', subscription = false) => ({
		parent: async () => ({ user: owner === null ? null : { subscription } }),
		locals: { user: owner === null ? null : { user_id: owner } },
		url: new URL(`http://localhost/${query}`),
		setHeaders: () => {},
		cookies: { get: () => 'Europe/Belgrade' }
	});
	assert.deepEqual(await home.load(homeEvent(null)), {
		view: 'library',
		library: null,
		analytics: null
	});
	const empty = await home.load(homeEvent(userId + 1));
	assert.deepEqual(empty.library, []);
	const library = await home.load(homeEvent(userId));
	assert.deepEqual(
		library.library.map((item) => item.id),
		[publicId]
	);
	assert.deepEqual((await home.load(homeEvent(userId, '?view=archive'))).library, []);

	const event = (method = 'GET', owner = userId) => ({
		url: new URL(
			`http://localhost/api/campaigns/redirect?id=${publicId}&token=${link.rows[0].slug}`
		),
		request: new Request(
			`http://localhost/api/campaigns/redirect?id=${publicId}&token=${link.rows[0].slug}`,
			{
				method,
				headers: { 'user-agent': 'Mozilla/5.0 iPhone Safari/605' }
			}
		),
		getClientAddress: () => '192.0.2.1',
		locals: { user: owner === null ? null : { user_id: owner } }
	});
	for (let i = 0; i < 2; i++) {
		const res = await redirect.GET(event());
		assert.equal(res.status, 302);
		assert.equal(res.headers.get('location'), 'https://example.com/');
		assert.equal(res.headers.get('cache-control'), 'no-store');
	}
	await redirect.GET(event('HEAD'));
	const rows = await pool.query('SELECT * FROM scan_events WHERE campaign_id=$1 ORDER BY id', [id]);
	assert.equal(rows.rowCount, 2);
	assert.equal(rows.rows[0].is_rapid_repeat, false);
	assert.equal(rows.rows[1].is_rapid_repeat, true);
	assert.equal(rows.rows[0].visitor_hash, rows.rows[1].visitor_hash);
	assert.equal((await analytics.GET(event('GET', null))).status, 401);
	assert.equal((await analytics.GET(event('GET', userId + 1))).status, 404);
	const result = await (await analytics.GET(event())).json();
	assert.equal(result.summary.total, 2);
	assert.equal(result.summary.daily_visitor_sum, 1);
	assert.equal(result.summary.rapid_repeats, 1);
	assert.equal((await home.load(homeEvent(userId))).library[0].openings, 2);
	const statistics = await home.load(
		homeEvent(userId, `?view=statistics&days=7&campaign=${publicId}`)
	);
	assert.equal(statistics.analytics.campaign, publicId);
	assert.equal(statistics.analytics.daily.length, 7);
	assert.equal(
		statistics.analytics.daily.reduce((sum, row) => sum + row.total, 0),
		2
	);
	assert.equal(
		statistics.analytics.daily.reduce((sum, row) => sum + row.visitors, 0),
		1
	);
	const otherStatistics = await home.load(
		homeEvent(userId + 1, `?view=statistics&campaign=${publicId}`)
	);
	assert.equal(otherStatistics.analytics.campaign, '');
	assert.equal(otherStatistics.analytics.daily.length, 30);
	assert.equal(
		otherStatistics.analytics.daily.reduce((sum, row) => sum + row.total, 0),
		0
	);
	await pool.query("UPDATE campaigns SET status = 'archived' WHERE campaign_id = $1", [id]);
	assert.deepEqual((await home.load(homeEvent(userId))).library, []);
	const archive = await home.load(homeEvent(userId, '?view=archive'));
	assert.deepEqual(
		archive.library.map((item) => item.id),
		[publicId]
	);
	await pool.query("UPDATE campaigns SET status = 'active' WHERE campaign_id = $1", [id]);
	console.log('PASS workspace: library, archive, filters, visitor estimates and owner isolation');
	// The same UTC-day fingerprint can appear on both sides of local midnight.
	await pool.query(
		`UPDATE scan_events
		 SET occurred_at = ((now() AT TIME ZONE 'Asia/Tokyo')::date - 1)::timestamp
		     AT TIME ZONE 'Asia/Tokyo'
		     + CASE WHEN id = $1 THEN interval '-1 minute' ELSE interval '1 minute' END
		 WHERE campaign_id = $2`,
		[rows.rows[0].id, id]
	);
	const localEvent = event();
	localEvent.url.searchParams.set('timeZone', 'Asia/Tokyo');
	const localResult = await (await analytics.GET(localEvent)).json();
	assert.deepEqual(
		localResult.daily.map((day) => day.visitors),
		[1, 1]
	);
	assert.equal(localResult.summary.daily_visitor_sum, 2);

	const creation = await server.ssrLoadModule('/src/routes/api/campaigns/+server.ts');
	const view = await server.ssrLoadModule('/src/routes/view/[id]/+page.server.ts');
	const valuesByType = {
		url: { url: 'https://example.com' },
		text: { text: 'Hello' },
		email: { email: 'test@example.com' },
		phone: { phone: '+381601234567' },
		sms: { phone: '+381601234567', message: 'Hello' },
		wifi: { ssid: 'Test', password: 'example', encryption: 'WPA', hidden: 'false' },
		vcard: { firstName: 'Test' },
		location: { latitude: '44', longitude: '20' },
		pdf: { media_urls: 'https://example.com/menu.pdf' },
		mp3: { media_urls: 'https://example.com/audio.mp3' },
		gallery: { media_urls: 'https://example.com/a.jpg\nhttps://example.com/b.jpg' }
	};
	for (const [purpose, values] of Object.entries(valuesByType)) {
		const response = await creation.POST({
			locals: { user: { user_id: userId } },
			url: new URL('http://localhost/api/campaigns'),
			request: new Request('http://localhost/api/campaigns', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title: 'Purpose test',
					...(purpose === 'text' ? {} : { description: 'Fixture' }),
					purpose,
					values
				})
			})
		});
		assert.equal(response.status, 200, `${purpose}: ${response.status}`);
		const body = await response.json();
		assert.equal(body.campaign.purpose, purpose);
		if (['pdf', 'mp3', 'gallery'].includes(purpose)) {
			const result = await view.load({
				params: { id: body.campaign.public_token },
				setHeaders: () => {},
				cookies: { get: () => 'Europe/Belgrade' }
			});
			assert.equal(result.campaign.purpose, purpose);
		} else if (purpose !== 'url') assert.ok(body.campaign.qr_payload);
	}
	console.log('PASS all 11 campaign purposes persisted; media landing pages load');
	const updateEvent = (owner, payload) => ({
		locals: { user: owner ? { user_id: owner } : null },
		url: new URL(`http://localhost/api/campaigns?id=${publicId}`),
		request: new Request(`http://localhost/api/campaigns?id=${publicId}`, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload)
		})
	});
	const patch = {
		title: 'Edited title',
		description: '',
		purpose: 'url',
		values: { url: 'https://example.com/updated' },
		status: 'active',
		is_active: true,
		expiration_date: null
	};
	assert.equal((await creation.PATCH(updateEvent(null, patch))).status, 401);
	assert.equal((await creation.PATCH(updateEvent(userId + 1, patch))).status, 404);
	const changed = await creation.PATCH(updateEvent(userId, patch));
	assert.equal(changed.status, 200, await changed.clone().text());
	const updated = await changed.json();
	assert.equal(updated.campaign.title, patch.title);
	assert.equal(updated.campaign.public_token, link.rows[0].slug);
	assert.equal(
		(await redirect.GET(event())).headers.get('location'),
		'https://example.com/updated'
	);
	const paused = await creation.PATCH(updateEvent(userId, { ...patch, status: 'paused' }));
	assert.equal(paused.status, 200);
	assert.equal((await redirect.GET(event())).status, 404);
	await creation.PATCH(updateEvent(userId, patch));
	console.log(
		'PASS owner-scoped edits, all content fields, stable public token, changed destination and paused status'
	);

	const original = db.getClient;
	db.getClient = async () => {
		throw new Error('simulated analytics outage');
	};
	assert.equal((await redirect.GET(event())).status, 302);
	db.getClient = original;
	await pool.query(
		"UPDATE scan_events SET occurred_at = now() - interval '120 days' WHERE id = $1",
		[rows.rows[0].id]
	);
	const exportAnalytics = await server.ssrLoadModule(
		'/src/routes/api/campaigns/analytics/export/+server.ts'
	);
	const reportQuery = `days=365&campaign=${publicId}`;
	const exportEvent = (owner, query = reportQuery) => ({
		...homeEvent(owner),
		url: new URL(`http://localhost/api/campaigns/analytics/export?${query}`)
	});
	const year = (await home.load(homeEvent(userId, `?view=statistics&${reportQuery}`, true)))
		.analytics;
	const free = (await home.load(homeEvent(userId, `?view=statistics&${reportQuery}`))).analytics;
	assert.equal(year.daily.length, 365);
	assert.equal(free.daily.length, 30);
	assert.deepEqual(free.devices, []);
	assert.equal(
		year.daily.slice(0, -30).reduce((sum, day) => sum + day.total, 0),
		1
	);
	assert.ok(year.devices.some(({ device }) => device === 'mobile'));
	assert.equal((await exportAnalytics.GET(exportEvent(null))).status, 401);
	assert.equal(
		(await exportAnalytics.GET(exportEvent(userId, `campaign=${randomUUID()}`))).status,
		404
	);
	const csv = await exportAnalytics.GET(exportEvent(userId));
	assert.equal(csv.status, 200);
	assert.match(csv.headers.get('content-disposition'), /attachment/);
	const csvLines = (await csv.text()).trim().split('\r\n');
	assert.equal(csvLines.length, 366);
	assert.equal(
		csvLines[1],
		[year.daily[0].day, year.daily[0].total, year.daily[0].visitors, year.daily[0].bots].join(',')
	);

	await pool.query('UPDATE users SET subscription = false WHERE user_id = $1', [userId]);
	assert.equal((await exportAnalytics.GET(exportEvent(userId))).status, 403);
	console.log('PASS Pro analytics: 365 days, device breakdown, CSV and plan checks');
	const interstitial = await redirect.GET(event());
	assert.equal(interstitial.status, 200);
	assert.match(interstitial.headers.get('content-type'), /^text\/html/);
	assert.equal(interstitial.headers.get('location'), null);
	assert.match(await interstitial.text(), /href="https:\/\/example\.com\/updated"/);
	assert.equal(await (await redirect.GET(event('HEAD'))).text(), '');
	console.log('PASS Free Continue page and Pro direct redirect preserve the same QR link');
	await pool.query('UPDATE backlinks SET is_active=false WHERE backlink_id=$1', [
		link.rows[0].backlink_id
	]);
	assert.equal((await redirect.GET(event())).status, 404);
	console.log(
		'PASS real development DB: redirects, two persisted scans, rapid repeats, HEAD exclusion, owner isolation, outage fallback, inactive link'
	);
	quotaUserId = (
		await pool.query(
			'INSERT INTO users(name,email,password,subscription) VALUES($1,$2,$3,false) RETURNING user_id',
			['Campaign limit test', `limit-${randomUUID()}@example.invalid`, 'disabled-test-account']
		)
	).rows[0].user_id;
	const field = await server.ssrLoadModule('/src/routes/api/campaigns/field/+server.ts');
	const writeCampaign = (method, status, campaignId) => {
		const url = new URL('http://localhost/api/campaigns');
		if (campaignId) url.searchParams.set('id', campaignId);
		return creation[method]({
			locals: { user: { user_id: quotaUserId } },
			url,
			request: new Request(url, {
				method,
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ ...patch, status })
			})
		});
	};
	const setCampaignStatus = (id, value) =>
		field.PATCH({
			locals: { user: { user_id: quotaUserId } },
			request: new Request('http://localhost/api/campaigns/field', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ id, field: 'status', value })
			})
		});
	const attempts = await Promise.all(
		Array.from({ length: 4 }, () => writeCampaign('POST', 'active'))
	);
	assert.deepEqual(attempts.map((result) => result.status).sort(), [200, 200, 200, 409]);
	const activeCampaign = (await attempts.find((result) => result.ok).json()).campaign;
	const pausedCampaign = await writeCampaign('POST', 'paused');
	assert.equal(pausedCampaign.status, 200);
	const pausedId = (await pausedCampaign.json()).campaign.campaign_id;
	assert.equal((await writeCampaign('PATCH', 'active', activeCampaign.campaign_id)).status, 200);
	assert.equal((await writeCampaign('PATCH', 'active', pausedId)).status, 409);
	assert.equal((await setCampaignStatus(pausedId, 'active')).status, 409);
	assert.equal((await setCampaignStatus(activeCampaign.campaign_id, 'paused')).status, 200);
	assert.equal((await setCampaignStatus(pausedId, 'active')).status, 200);
	assert.equal((await writeCampaign('POST', 'active', undefined)).status, 409);
	await pool.query('UPDATE users SET subscription = true WHERE user_id = $1', [quotaUserId]);
	assert.equal((await setCampaignStatus(activeCampaign.campaign_id, 'active')).status, 200);
	await pool.query('UPDATE users SET subscription = false WHERE user_id = $1', [quotaUserId]);
	assert.equal((await writeCampaign('PATCH', 'active', activeCampaign.campaign_id)).status, 200);
	assert.equal((await writeCampaign('POST', 'active', undefined)).status, 409);
	console.log(
		'PASS campaign limits: concurrent creation, both activation paths, upgrade and downgrade'
	);
} finally {
	await pool.query('DELETE FROM users WHERE user_id = ANY($1::int[])', [
		[userId, quotaUserId].filter(Boolean)
	]);
	await pool.end();
	await server.close();
	console.log('Temporary integration fixtures removed');
}

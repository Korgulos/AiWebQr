import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { createServer, loadEnv } from 'vite';
import pg from 'pg';

const connectionString = loadEnv('development', process.cwd(), '').DATABASE_URL;
const pool = new pg.Pool({ connectionString, connectionTimeoutMillis: 10000 });
const priceId = 'pri_' + 'a'.repeat(26);
const transactionId = 'txn_' + 'b'.repeat(26);
const subscriptionId = 'sub_' + 'c'.repeat(26);
const customerId = 'ctm_' + 'd'.repeat(26);
const secret = 'local-test-notification-secret';
const origin = 'https://billing.example.test';
const testEnv = {
	PADDLE_ENV: 'sandbox',
	PADDLE_API_KEY: 'mock-sandbox-key',
	PADDLE_CLIENT_TOKEN: 'test_mock',
	PADDLE_WEBHOOK_SECRET: secret,
	PADDLE_PRO_PRICE_ID: priceId,
	PADDLE_CHECKOUT_URL: origin + '/billing/checkout'
};
const app = await createServer({
	server: { middlewareMode: true, hmr: false, ws: false },
	optimizeDeps: { noDiscovery: true, include: [] },
	cacheDir: '/tmp/aiwebqr-development-billing-cache',
	plugins: [
		{
			name: 'billing-test-environment',
			enforce: 'pre',
			resolveId(id) {
				if (id === '$env/dynamic/private') return '\0billing-test-env';
			},
			load(id) {
				if (id === '\0billing-test-env') return `export const env = ${JSON.stringify(testEnv)};`;
			}
		}
	]
});

const ids = [];
const originalFetch = globalThis.fetch;
try {
	const { db } = await app.ssrLoadModule('/src/lib/server/db.ts');
	db.query = async (sql, params) => (await pool.query(sql, params)).rows;
	db.getClient = () => pool.connect();
	const checkout = await app.ssrLoadModule('/src/routes/api/billing/checkout/+server.ts');
	const checkoutPage = await app.ssrLoadModule('/src/routes/billing/checkout/+page.server.ts');
	const webhook = await app.ssrLoadModule('/src/routes/api/billing/webhook/+server.ts');
	const portal = await app.ssrLoadModule('/src/routes/api/billing/portal/+server.ts');
	const { closeBillingBeforeAccountDeletion } = await app.ssrLoadModule(
		'/src/lib/server/paddle-billing.ts'
	);

	for (let i = 0; i < 2; i++) {
		const { rows } = await pool.query(
			'INSERT INTO users(name,email,password,subscription) VALUES($1,$2,$3,false) RETURNING user_id',
			['Billing test', `bill-${randomUUID()}@example.invalid`, 'disabled-test-account']
		);
		ids.push(rows[0].user_id);
	}

	let transactionCreations = 0;
	let transactionStatus = 'ready';
	let subscriptionStatus = 'active';
	const activeTime = '2026-01-01T00:00:00Z';
	const canceledTime = '2026-02-01T00:00:00Z';
	let providerUpdatedAt = activeTime;
	globalThis.fetch = async (url, options) => {
		const endpoint = new URL(url);
		assert.equal(endpoint.origin, 'https://sandbox-api.paddle.com');
		const respond = (data) => Response.json({ data });
		if (endpoint.pathname === '/transactions' && options.method === 'POST') {
			transactionCreations++;
			const body = JSON.parse(options.body);
			assert.deepEqual(body.items, [{ price_id: priceId, quantity: 1 }]);
			assert.equal(body.checkout, undefined);
			return respond({
				id: transactionId,
				checkout: { url: testEnv.PADDLE_CHECKOUT_URL + '?_ptxn=' + transactionId }
			});
		}
		if (endpoint.pathname === `/transactions/${transactionId}`) {
			if (options.method === 'PATCH') {
				assert.deepEqual(JSON.parse(options.body), { status: 'canceled' });
				transactionStatus = 'canceled';
			}
			return respond({ status: transactionStatus, items: [{ price: { id: priceId }, quantity: 1 }] });
		}
		if (endpoint.pathname === `/subscriptions/${subscriptionId}`) {
			return respond({
				id: subscriptionId,
				customer_id: customerId,
				status: subscriptionStatus,
				updated_at: providerUpdatedAt,
				items: [{ price: { id: priceId } }]
			});
		}
		if (endpoint.pathname === `/customers/${customerId}/portal-sessions`) {
			return respond({
				urls: { general: { overview: 'https://sandbox-customer-portal.paddle.com/session' } }
			});
		}
		throw new Error('Unexpected payment provider call');
	};

	const asUser = (userId) => ({
		locals: { user: userId ? { user_id: userId } : null },
		url: new URL(origin)
	});
	const [owner, other] = ids;
	assert.equal((await checkout.POST(asUser(null))).status, 401);
	assert.equal(
		(await checkout.POST({ ...asUser(owner), url: new URL('http://localhost:5173') })).status,
		503
	);
	const attempts = await Promise.all([checkout.POST(asUser(owner)), checkout.POST(asUser(owner))]);
	const paymentPage = new URL(origin + '/billing/checkout?_ptxn=' + transactionId);
	for (const response of attempts) assert.equal((await response.json()).url, paymentPage.href);
	assert.equal(transactionCreations, 1);
	assert.equal(
		(await checkoutPage.load({ ...asUser(owner), url: paymentPage })).clientToken,
		testEnv.PADDLE_CLIENT_TOKEN
	);
	await assert.rejects(() => checkoutPage.load({ ...asUser(other), url: paymentPage }), {
		status: 404
	});

	const signed = (event, timestamp = Math.floor(Date.now() / 1000), valid = true, source = "192.0.2.10") => {
		const body = JSON.stringify(event);
		const digest = valid
			? createHmac('sha256', secret).update(`${timestamp}:${body}`).digest('hex')
			: '0'.repeat(64);
		return webhook.POST({
			getClientAddress: () => source,
			request: new Request(origin + '/api/billing/webhook', {
				method: 'POST',
				body,
				headers: { 'Paddle-Signature': `ts=${timestamp};h1=${digest}` }
			})
		});
	};
	const isPro = async () =>
		(await pool.query('SELECT subscription FROM users WHERE user_id = $1', [owner])).rows[0]
			.subscription;
	const completed = {
		event_type: 'transaction.completed',
		data: { id: transactionId, subscription_id: subscriptionId }
	};
	assert.equal((await signed(completed, undefined, false)).status, 401);
	assert.equal((await signed(completed, Math.floor(Date.now() / 1000) - 60)).status, 401);
	assert.equal(await isPro(), false);
	assert.equal((await signed(completed)).status, 200);
	assert.equal((await signed(completed)).status, 200);
	assert.equal(await isPro(), true);
	assert.equal((await portal.POST(asUser(other))).status, 404);
	assert.equal((await portal.POST(asUser(owner))).status, 200);

	const checkDeletion = async () => {
		const client = await pool.connect();
		try {
			return await closeBillingBeforeAccountDeletion(client, owner);
		} finally {
			client.release();
		}
	};
	assert.match(await checkDeletion(), /Cancel your Paddle subscription/);

	subscriptionStatus = 'paused';
	providerUpdatedAt = '2026-01-15T00:00:00Z';
	assert.equal(
		(await signed({ event_type: 'subscription.paused', data: { id: subscriptionId } })).status,
		200
	);
	assert.equal(await isPro(), false);
	const blockedUpgrade = await checkout.POST(asUser(owner));
	assert.equal(blockedUpgrade.status, 409);
	assert.equal((await blockedUpgrade.json()).code, 'subscription_exists');
	assert.equal(transactionCreations, 1);
	assert.equal((await portal.POST(asUser(owner))).status, 200);

	subscriptionStatus = 'canceled';
	providerUpdatedAt = canceledTime;
	assert.equal(
		(await signed({ event_type: 'subscription.canceled', data: { id: subscriptionId } })).status,
		200
	);
	assert.equal(await isPro(), false);
	assert.equal(await checkDeletion(), null);
	subscriptionStatus = 'active';
	providerUpdatedAt = activeTime;
	assert.equal((await signed(completed)).status, 200);
	assert.equal(await isPro(), false, 'older provider snapshots cannot restore Pro');
	const { env: billingEnv } = await app.ssrLoadModule('$env/dynamic/private');
	billingEnv.PADDLE_ENV = 'production';
	billingEnv.PADDLE_CLIENT_TOKEN = 'live_mock';
	let lookupCount = 0;
	globalThis.fetch = async (url) => {
		assert.equal(url, 'https://api.paddle.com/ips');
		lookupCount++;
		if (lookupCount === 1) return new Response(null, { status: 503 });
		return Response.json({ data: { ipv4_cidrs: ['192.0.2.10/32'] } });
	};
	const ignored = { event_type: 'customer.updated', data: { id: customerId } };
	assert.equal((await signed(ignored, undefined, false)).status, 401);
	assert.equal(lookupCount, 0);
	assert.equal((await signed(ignored)).status, 503);
	assert.equal((await signed(ignored, undefined, true, '192.0.2.11')).status, 403);
	assert.equal((await signed(ignored)).status, 200);
	assert.equal(lookupCount, 2);
	console.log('PASS Live webhook IP allowlist, refresh recovery and signature ordering');

	console.log(
		'PASS Paddle billing: checkout reuse, ownership, signed updates, portal and cancellation'
	);
} finally {
	globalThis.fetch = originalFetch;
	try {
		if (ids.length) await pool.query('DELETE FROM users WHERE user_id = ANY($1::int[])', [ids]);
	} finally {
		await Promise.all([app.close(), pool.end()]);
	}
}

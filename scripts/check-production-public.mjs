import assert from 'node:assert/strict';

const origin = new URL(process.env.SITE_ORIGIN ?? 'https://www.qr-gen-me.com').origin;
const routes = [
	['/', 200],
	['/arte-qr-gen', 200],
	['/login', 200],
	['/api/campaigns', 401],
	['/analytics-draft', 404],
	['/qr-gen', 302]
];

const results = await Promise.allSettled(
	routes.map(async ([path, status]) => {
		const response = await fetch(new URL(path, origin), {
			redirect: 'manual',
			signal: AbortSignal.timeout(30_000)
		});
		if (path === '/qr-gen') {
			assert.ok([status, 303, 307].includes(response.status), `${path} must redirect`);
			const location = response.headers.get('location');
			assert.ok(location, `${path} must send a Location header`);
			assert.equal(new URL(location, origin).href, `${origin}/`);
		} else {
			assert.equal(response.status, status, `${path} status`);
		}
		if (path === '/') assert.match(await response.text(), /QR/);
		else await response.body?.cancel();
		console.log(`PASS ${path} (HTTP ${response.status})`);
	})
);

for (const [index, result] of results.entries()) {
	if (result.status === 'rejected') {
		console.error(`FAIL ${routes[index][0]}: ${result.reason.message}`);
		process.exitCode = 1;
	}
}

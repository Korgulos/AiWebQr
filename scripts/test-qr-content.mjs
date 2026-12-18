import assert from 'node:assert/strict';
import { createServer } from 'vite';
const server = await createServer({
	configFile: false,
	appType: 'custom',
	optimizeDeps: { noDiscovery: true, entries: [] },
	cacheDir: 'node_modules/.cache/qr-content-test-cache',
	server: { middlewareMode: true, hmr: false, ws: false }
});
let checks = 0;
function check(name, test) {
	test();
	checks++;
	console.log(`PASS ${name}`);
}
try {
	const {
		buildQRContent: build,
		emptyContent,
		contrastRatio
	} = await server.ssrLoadModule('/src/lib/qr-content.ts');
	const data = (values) => ({ ...emptyContent(), ...values });
	const { nextGifPage, gifDiscoveryRequest } = await server.ssrLoadModule(
		'/src/lib/gif-discovery.ts'
	);
	const { qrFrames, hasFrameLabel, decoratedHeight, decorateQR, exportQR, bodyPolygon, eyeShapePath } =
		await server.ssrLoadModule('/src/lib/qr-design.ts');
	const { parseQRStyle } = await server.ssrLoadModule('/src/lib/qr-style-preset.ts');
	check('default GIF discovery changes pages without repeating until the pool wraps', () => {
		const pages = [];
		let current = nextGifPage(null, () => 0.5);
		for (let i = 0; i < 10; i++) {
			pages.push(current);
			current = nextGifPage(current);
		}
		assert.equal(new Set(pages).size, 10);
		assert.equal(current, pages[0]);
	});
	check(
		'empty GIF searches use rated trending pages and explicit searches preserve their term',
		() => {
			const trending = gifDiscoveryRequest('  ', 3);
			assert.equal(trending.path, 'trending');
			assert.equal(trending.params.offset, '36');
			assert.equal(trending.params.rating, 'g');
			assert.ok(!('q' in trending.params));
			const search = gifDiscoveryRequest(' ocean waves ', 1);
			assert.equal(search.path, 'search');
			assert.equal(search.params.q, 'ocean waves');
			assert.equal(search.params.offset, '12');
		}
	);

	check('website URLs normalize and reject executable schemes and embedded credentials', () => {
		assert.equal(
			build('url', data({ url: ' https://example.com/a?x=1 ' })),
			'https://example.com/a?x=1'
		);
		for (const url of [
			'javascript:alert(1)',
			'data:text/html,test',
			'https://name:pass@example.com',
			'example.com'
		])
			assert.throws(() => build('url', data({ url })));
	});
	check('text keeps line breaks and rejects whitespace-only messages', () => {
		assert.equal(build('text', data({ text: 'Hello\nQR world' })), 'Hello\nQR world');
		assert.throws(() => build('text', data({ text: '   ' })));
	});
	check('email encodes reserved query characters and line breaks as data', () => {
		const result = build(
			'email',
			data({
				email: 'hello@example.com',
				subject: 'A & B',
				message: 'Hello\nBcc: other@example.com'
			})
		);
		assert.equal(
			result,
			'mailto:hello@example.com?subject=A%20%26%20B&body=Hello%0ABcc%3A%20other%40example.com'
		);
		assert.throws(() => build('email', data({ email: 'hello@example.com?bcc=other@example.com' })));
	});
	check('phone and SMS use actionable scanner payloads', () => {
		assert.equal(build('phone', data({ phone: '+381 (60) 123-4567' })), 'tel:+381601234567');
		assert.equal(
			build('sms', data({ phone: '+381601234567', message: 'Meet at 10:30' })),
			'SMSTO:+381601234567:Meet at 10:30'
		);
		assert.throws(() => build('phone', data({ phone: 'call me' })));
	});
	check('Wi-Fi names and passwords escape delimiters and preserve meaningful spaces', () => {
		const result = build(
			'wifi',
			data({ ssid: 'Cafe;WiFi', password: ' a:b\\c,;" ', hidden: 'true' })
		);
		assert.equal(result, 'WIFI:T:WPA;S:Cafe\\;WiFi;P: a\\:b\\\\c\\,\\;\\" ;H:true;;');
		assert.equal(
			build('wifi', data({ ssid: 'Public', encryption: 'nopass', password: 'ignored' })),
			'WIFI:T:nopass;S:Public;H:false;;'
		);
		assert.throws(() => build('wifi', data({ ssid: 'Private', password: '' })));
	});
	check('vCard escapes injected fields and retains structured name and address', () => {
		const result = build(
			'vcard',
			data({
				firstName: 'Ana',
				lastName: 'Test;Family',
				organization: 'Acme\nTEL:12345',
				city: 'Belgrade',
				country: 'Serbia'
			})
		);
		assert.ok(result.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n'));
		assert.ok(result.includes('N:Test\\;Family;Ana;;;\r\n'));
		assert.ok(result.includes('ORG:Acme\\nTEL:12345\r\n'));
		assert.ok(!result.includes('\r\nTEL:12345'));
		assert.ok(result.includes('ADR;TYPE=WORK:;;;Belgrade;;;Serbia'));
		assert.ok(result.endsWith('\r\nEND:VCARD'));
	});
	check('geographic boundaries accept zero and reject empty or out-of-range coordinates', () => {
		assert.equal(build('location', data({ latitude: '0', longitude: '0' })), 'geo:0,0');
		assert.equal(build('location', data({ latitude: '-90', longitude: '180' })), 'geo:-90,180');
		for (const values of [
			{ latitude: '', longitude: '0' },
			{ latitude: '91', longitude: '0' },
			{ latitude: '0', longitude: '-181' }
		])
			assert.throws(() => build('location', data(values)));
	});
	check('contrast warning distinguishes readable and matching colors', () => {
		assert.equal(contrastRatio('#000000', '#ffffff'), 21);
		assert.equal(contrastRatio('#ffffff', '#ffffff'), 1);
		assert.ok(contrastRatio('#4338ca', '#ffffff') > 4.5);
	});
	check('Star body modules have five tips and five recessed vertices', () => {
		const points = bodyPolygon('star', 0, 0, 1, 1).split(' ');
		assert.equal(points.length, 10);
		for (const [index, point] of points.entries()) {
			const [x, y] = point.split(',').map(Number);
			assert.ok(Math.abs(Math.hypot(x - 0.5, y - 0.55) - (index % 2 ? 0.49 : 0.68)) < 1e-9);
		}
	});
	check('all five eye-center star tips and recesses fit inside the marker paint', () => {
		const path = eyeShapePath('star', 10, 20, 100, false);
		assert.equal((path.match(/M /g) ?? []).length, 1);
		assert.equal((path.match(/L /g) ?? []).length, 9);
		assert.ok(path.endsWith(' Z'));
		const vertices = [...path.matchAll(/[ML] ([\d.]+) ([\d.]+)/g)];
		assert.equal(vertices.length, 10);
		for (const [index, [, px, py]] of vertices.entries()) {
			const x = Number(px);
			const y = Number(py);
			assert.ok(x >= 10 && x <= 110 && y >= 20 && y <= 120);
			const radius = Math.hypot(x - 60, y - 73);
			assert.ok(index % 2 ? radius < 35 : radius > 48);
		}
	});
	check('Cross body modules have four plus-shaped arms and deeply inset corners', () => {
		const points = bodyPolygon('cross', 0, 0, 1, 1).split(' ');
		assert.equal(points.length, 12);
		for (const arm of [
			['0.24,0', '0.76,0'],
			['1,0.24', '1,0.76'],
			['0.76,1', '0.24,1'],
			['0,0.76', '0,0.24']
		]) {
			assert.ok(arm.every((point) => points.includes(point)));
		}
	});
	check('frame metadata and decorated dimensions reserve space only for labeled CTA frames', () => {
		assert.deepEqual(
			qrFrames.map((frame) => frame.id),
			['none', 'outline', 'rounded', 'brackets', 'label-bottom', 'label-top', 'badge']
		);
		for (const frame of qrFrames) {
			const labeled = ['label-bottom', 'label-top', 'badge'].includes(frame.id);
			assert.equal(hasFrameLabel(frame.id), labeled);
			assert.equal(decoratedHeight(600, frame.id), labeled ? 696 : 600);
		}
	});
	check('decorateQR adds CTA text frames while preserving defs, quiet-zone panel, and idempotency', () => {
		function createMockSvg() {
			const makeNode = (tagName, attrs = {}) => {
				const node = {
					tagName,
					attrs: new Map(Object.entries(attrs).map(([k, v]) => [k, String(v)])),
					children: [],
					textContent: '',
					ownerDocument: null,
					hasAttribute(name) {
						return this.attrs.has(name);
					},
					getAttribute(name) {
						return this.attrs.get(name) ?? null;
					},
					setAttribute(name, value) {
						this.attrs.set(name, String(value));
					},
					appendChild(child) {
						for (const parent of [svg, ...svg.children]) {
							const idx = parent.children.indexOf(child);
							if (idx !== -1) parent.children.splice(idx, 1);
						}
						this.children.push(child);
						return child;
					},
					insertBefore(child, ref) {
						const idx = this.children.indexOf(ref);
						if (idx === -1) this.children.push(child);
						else this.children.splice(idx, 0, child);
						return child;
					},
					querySelector(selector) {
						if (selector === 'clipPath[id^="clip-path-dot-color-"]') {
							const defs = this.children.find((c) => c.tagName === 'defs');
							return defs?.children.find((c) => (c.getAttribute('id') || '').startsWith('clip-path-dot-color-')) ?? null;
						}
						return null;
					},
					querySelectorAll(tag) {
						return this.children.filter((c) => c.tagName === tag);
					}
				};
				return node;
			};
			const doc = {
				createElementNS(_ns, tag) {
					const el = makeNode(tag);
					el.ownerDocument = doc;
					return el;
				}
			};
			const svg = makeNode('svg', { width: 600, height: 600, viewBox: '0 0 600 600' });
			svg.ownerDocument = doc;
			const defs = doc.createElementNS('http://www.w3.org/2000/svg', 'defs');
			const clip = doc.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
			clip.setAttribute('id', 'clip-path-dot-color-1');
			defs.appendChild(clip);
			const bg = doc.createElementNS('http://www.w3.org/2000/svg', 'rect');
			const modules = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
			svg.appendChild(defs);
			svg.appendChild(bg);
			svg.appendChild(modules);
			return { svg, defs, bg, modules };
		}

		for (const frame of ['label-bottom', 'label-top', 'badge']) {
			const { svg, defs, bg, modules } = createMockSvg();
			decorateQR(svg, 600, {
				body: 'square',
				frame,
				color: '#111827',
				caption: '  SCAN NOW FOR EXTRA LONG CTA TEXT 12345  ',
				textColor: '#ffffff'
			});
			assert.equal(svg.getAttribute('width'), '600');
			assert.equal(svg.getAttribute('height'), '696');
			assert.equal(svg.getAttribute('viewBox'), '0 0 600 696');
			assert.equal(svg.getAttribute('data-frame-style'), frame);
			assert.equal(svg.children[0], defs, 'defs must stay at SVG root');

			const core = svg.children.find((c) => c.hasAttribute('data-qr-core'));
			assert.ok(core, 'QR modules must be wrapped in data-qr-core');
			const pad = 600 * 0.035;
			const expectedTop = frame === 'label-top' ? 96 : 0;
			assert.equal(
				core.getAttribute('transform'),
				`translate(${pad} ${expectedTop + pad}) scale(${1 - (2 * pad) / 600})`
			);
			assert.deepEqual(core.children, [bg, modules]);

			const coreIndex = svg.children.indexOf(core);
			const panel = svg.children[coreIndex - 1];
			assert.equal(panel.tagName, 'rect');
			assert.equal(panel.getAttribute('fill'), '#ffffff');
			assert.equal(panel.getAttribute('x'), String(pad));
			assert.equal(panel.getAttribute('y'), String(expectedTop + pad));
			assert.equal(panel.getAttribute('width'), String(600 - 2 * pad));
			assert.equal(panel.getAttribute('height'), String(600 - 2 * pad));

			const text = svg.children.find((c) => c.tagName === 'text');
			assert.ok(text, 'CTA frame must append a text caption element');
			assert.equal(text.textContent, 'SCAN NOW FOR EXTRA LONG CTA TEXT');
			assert.equal(text.getAttribute('fill'), '#ffffff');
			assert.equal(text.getAttribute('y'), String(frame === 'label-top' ? 48 : 648));

			const childCountBefore = svg.children.length;
			decorateQR(svg, 600, {
				body: 'square',
				frame,
				color: '#000000',
				caption: 'SECOND',
				textColor: '#ffffff'
			});
			assert.equal(svg.children.length, childCountBefore, 'decorateQR must be idempotent');
		}
	});
	const svgBlob = new Blob(['<svg></svg>'], { type: 'image/svg+xml' });
	assert.equal(await exportQR({ getRawData: async () => svgBlob }, 'svg'), svgBlob);
	await assert.rejects(() => exportQR({ getRawData: async () => null }, 'svg'), /Generate a QR code first/);
	checks++;
	console.log('PASS exportQR returns raw SVG blob and rejects missing QR data');

	check('QR style presets validate CTA frame styles and caption bounds', () => {
		const base = {
			mainColor: '#111827',
			backgroundColor: '#ffffff',
			transparent: false,
			useGradient: false,
			gradientColor1: '#4338ca',
			gradientColor2: '#7c3aed',
			gradientType: 'linear',
			gradientRotation: 90,
			customEyes: false,
			eyeFrameColor: '#111827',
			eyeBallColor: '#111827',
			eyeFrameMode: 'solid',
			eyeBallMode: 'solid',
			eyeFrameEndColor: '#4338ca',
			eyeBallEndColor: '#075985',
			eyeFrameRotation: 90,
			eyeBallRotation: 90,
			bodyStyle: 'square',
			outerFrame: 'badge',
			frameColor: '#075985',
			frameCaption: 'SCAN ME',
			frameStyle: 'square',
			ballStyle: 'square'
		};
		assert.deepEqual(parseQRStyle(base), base);
		const custom = {
			...base,
			bodyStyle: 'pill-dots',
			frameStyle: 'chamfered',
			ballStyle: 'soft-square'
		};
		assert.deepEqual(parseQRStyle(custom), custom);
		for (const bodyStyle of ['diamond', 'star', 'cross']) {
			const themed = { ...custom, bodyStyle, frameStyle: bodyStyle, ballStyle: bodyStyle };
			assert.deepEqual(parseQRStyle(themed), {
				...themed,
				frameStyle: bodyStyle === 'star' ? 'square' : bodyStyle
			});
		}
		assert.equal(parseQRStyle({ ...base, outerFrame: 'invalid-frame' }), null);
		assert.equal(parseQRStyle({ ...base, frameCaption: 'x'.repeat(33) }), null);
		assert.equal(parseQRStyle({ ...base, frameCaption: 'bad\0caption' }), null);
	});
	console.log(`${checks} QR content checks passed.`);
} finally {
	await server.close();
}

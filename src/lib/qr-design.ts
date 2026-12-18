import type { DotType } from 'qr-code-styling';

export const bodyShapes = [
	'square',
	'dots',
	'rounded',
	'classy',
	'classy-rounded',
	'extra-rounded',
	'small-dots',
	'diamond',
	'vertical-bars',
	'horizontal-bars',
	'rounded-tiles',
	'chamfered',
	'pill-dots',
	'star',
	'cross',
	'alternating-lines',
	'square-dot-mosaic'
] as const;
export type BodyShape = (typeof bodyShapes)[number];
export const eyeShapes = [
	'square',
	'dot',
	'extra-rounded',
	'rounded',
	'classy',
	'classy-rounded',
	'chamfered',
	'soft-square',
	'star',
	'cross',
	'diamond'
] as const;
export type EyeShape = (typeof eyeShapes)[number];
export const eyeFrameShapes = eyeShapes.filter((shape) => shape !== 'star');
export const qrFrames = [
	{ id: 'none', label: 'No frame' },
	{ id: 'outline', label: 'Outline' },
	{ id: 'rounded', label: 'Rounded' },
	{ id: 'brackets', label: 'Corner brackets' },
	{ id: 'label-bottom', label: 'Bottom label' },
	{ id: 'label-top', label: 'Top label' },
	{ id: 'badge', label: 'Rounded badge' }
] as const;
export type FrameStyle = (typeof qrFrames)[number]['id'];
export type QRDecoration = {
	body: BodyShape;
	eyeFrame?: EyeShape;
	eyeCenter?: EyeShape;
	frame: FrameStyle;
	color: string;
	caption: string;
	textColor: string;
};
export const baseBodyShape = (shape: BodyShape): DotType =>
	shape === 'small-dots'
		? 'dots'
		: [
					'diamond',
					'vertical-bars',
					'horizontal-bars',
					'rounded-tiles',
					'chamfered',
					'pill-dots',
					'star',
					'cross',
					'alternating-lines',
					'square-dot-mosaic'
			  ].includes(shape)
			? 'square'
			: (shape as DotType);
export const hasFrameLabel = (frame: FrameStyle) =>
	['label-bottom', 'label-top', 'badge'].includes(frame);
export const decoratedHeight = (width: number, frame: FrameStyle) =>
	width + (hasFrameLabel(frame) ? Math.round(width * 0.16) : 0);
const ns = 'http://www.w3.org/2000/svg';

export function patternedBodyPath(
	shape: 'alternating-lines' | 'square-dot-mosaic',
	x: number,
	y: number,
	size: number,
	row: number,
	column: number
) {
	const alternate = (row + column) % 2 === 0;
	if (shape === 'square-dot-mosaic' && alternate) {
		const radius = size * 0.44;
		const center = y + size / 2;
		return `M ${x + size / 2 - radius} ${center} a ${radius} ${radius} 0 1 0 ${2 * radius} 0 a ${radius} ${radius} 0 1 0 ${-2 * radius} 0 Z`;
	}
	const insetX = shape === 'alternating-lines' && alternate ? size * 0.15 : 0;
	const insetY = shape === 'alternating-lines' && !alternate ? size * 0.15 : 0;
	return `M ${x + insetX} ${y + insetY} h ${size - 2 * insetX} v ${size - 2 * insetY} h ${2 * insetX - size} Z`;
}

function fivePointStar(cx: number, cy: number, radius: number, inner: number) {
	return Array.from({ length: 10 }, (_, index) => {
		const angle = (index * Math.PI) / 5 - Math.PI / 2;
		const distance = index % 2 === 0 ? radius : inner;
		return [cx + Math.cos(angle) * distance, cy + Math.sin(angle) * distance];
	});
}

// Broad centers and inset corners keep the dark module recognizable at smaller sizes.
export function bodyPolygon(
	shape: 'diamond' | 'star' | 'cross',
	x: number,
	y: number,
	w: number,
	h: number
) {
	if (shape === 'star')
		return fivePointStar(0.5, 0.55, 0.68, 0.49)
			.map(([px, py]) => `${x + px * w},${y + py * h}`)
			.join(' ');
	const points =
		shape === 'diamond'
			? [
					[0.5, 0],
					[1, 0.5],
					[0.5, 1],
					[0, 0.5]
				]
			: [
					[0.24, 0],
					[0.76, 0],
					[0.76, 0.24],
					[1, 0.24],
					[1, 0.76],
					[0.76, 0.76],
					[0.76, 1],
					[0.24, 1],
					[0.24, 0.76],
					[0, 0.76],
					[0, 0.24],
					[0.24, 0.24]
				];
	const scale = shape === 'diamond' ? 1.6 : 1;
	return points
		.map(
			([px, py]) => `${x + w * (0.5 + (px - 0.5) * scale)},${y + h * (0.5 + (py - 0.5) * scale)}`
		)
		.join(' ');
}

export function isCustomEyeShape(shape: EyeShape | undefined) {
	return (
		shape === 'chamfered' ||
		shape === 'soft-square' ||
		shape === 'diamond' ||
		shape === 'star' ||
		shape === 'cross'
	);
}

export const baseEyeShape = (shape: EyeShape): DotType | 'dot' => {
	if (
		shape === 'chamfered' ||
		shape === 'soft-square' ||
		shape === 'diamond' ||
		shape === 'star' ||
		shape === 'cross'
	)
		return 'square';
	return shape;
};

export function eyeShapePath(shape: EyeShape, x: number, y: number, size: number, ring: boolean) {
	if (shape === 'star') {
		return (
			'M ' +
			// Keep all five tips inside the SVG rectangle that paints the marker center.
			fivePointStar(x + size / 2, y + size * 0.53, size * 0.52, size * 0.3)
				.map(([px, py]) => `${px} ${py}`)
				.join(' L ') +
			' Z'
		);
	}
	const soft = shape === 'soft-square';
	let outer: string;
	if (shape === 'cross') {
		// Keep the center of each finder edge wide enough for the standard scan profile.
		const cut = 0.075;
		const points = [
			[cut, 0],
			[1 - cut, 0],
			[1 - cut, cut],
			[1, cut],
			[1, 1 - cut],
			[1 - cut, 1 - cut],
			[1 - cut, 1],
			[cut, 1],
			[cut, 1 - cut],
			[0, 1 - cut],
			[0, cut],
			[cut, cut]
		];
		outer = 'M ' + points.map(([px, py]) => `${x + size * px} ${y + size * py}`).join(' L ') + ' Z';
	} else {
		outer = cornerShapePath(
			x,
			y,
			size,
			size * (shape === 'diamond' ? 0.16 : soft ? 0.18 : 0.12),
			soft
		);
	}
	const inset = size / 7;
	return ring
		? outer + cornerShapePath(x + inset, y + inset, size - 2 * inset, size * 0.06, soft)
		: outer;
}

export function cornerShapePath(x: number, y: number, size: number, cut: number, soft = false) {
	const right = x + size;
	const bottom = y + size;
	const corner = (cx: number, cy: number, endX: number, endY: number) =>
		soft ? `Q ${cx} ${cy} ${endX} ${endY}` : `L ${endX} ${endY}`;
	return `M ${x + cut} ${y} H ${right - cut} ${corner(right, y, right, y + cut)} V ${bottom - cut} ${corner(right, bottom, right - cut, bottom)} H ${x + cut} ${corner(x, bottom, x, bottom - cut)} V ${y + cut} ${corner(x, y, x + cut, y)} Z`;
}

function decorateEyes(svg: SVGElement, shape: EyeShape | undefined, ring: boolean) {
	if (!shape || !isCustomEyeShape(shape) || (ring && shape === 'star')) return;
	const kind = ring ? 'square' : 'dot';
	const paint = Array.from(svg.querySelectorAll('rect[clip-path]'));
	for (const clip of svg.querySelectorAll(`clipPath[id^="clip-path-corners-${kind}-color-"]`)) {
		const rect = paint.find((item) => item.getAttribute('clip-path') === `url('#${clip.id}')`);
		if (!rect) continue;
		const x = Number(rect.getAttribute('x'));
		const y = Number(rect.getAttribute('y'));
		const size = Number(rect.getAttribute('width'));
		const path = svg.ownerDocument.createElementNS(ns, 'path');
		path.setAttribute('clip-rule', 'evenodd');
		path.setAttribute('d', eyeShapePath(shape, x, y, size, ring));
		clip.replaceChildren(path);
	}
}

// The library separates data modules from finder patterns into clip paths.
// Alter only individual data modules, preserving each module's center.
export function decorateQR(svg: SVGElement, size: number, design: QRDecoration) {
	if (svg.hasAttribute('data-qr-decorated')) return;
	svg.setAttribute('data-qr-decorated', 'true');
	svg.setAttribute('data-body-shape', design.body);
	svg.setAttribute('data-frame-style', design.frame);
	const dots = svg.querySelector('clipPath[id^="clip-path-dot-color-"]');
	if (design.body === 'small-dots') {
		dots
			?.querySelectorAll('circle')
			.forEach((dot) => dot.setAttribute('r', String(Number(dot.getAttribute('r')) * 0.86)));
	} else if (baseBodyShape(design.body) === 'square' && design.body !== 'square') {
		dots?.querySelectorAll('rect').forEach((dot) => {
			const x = Number(dot.getAttribute('x')),
				y = Number(dot.getAttribute('y'));
			const w = Number(dot.getAttribute('width')),
				h = Number(dot.getAttribute('height'));
			if (design.body === 'alternating-lines' || design.body === 'square-dot-mosaic') {
				const path = svg.ownerDocument.createElementNS(ns, 'path');
				path.setAttribute(
					'd',
					patternedBodyPath(design.body, x, y, w, Math.floor(y / h), Math.floor(x / w))
				);
				dot.replaceWith(path);
			} else if (design.body === 'diamond' || design.body === 'star' || design.body === 'cross') {
				// Keep alternating modules square so the decoder can still follow the grid.
				const column = Math.floor(x / w);
				const row = Math.floor(y / h);
				if (design.body === 'star' ? column % 3 || row % 2 : (column + row) % 2 === 0) return;
				const polygon = svg.ownerDocument.createElementNS(ns, 'polygon');
				polygon.setAttribute('points', bodyPolygon(design.body, x, y, w, h));
				dot.replaceWith(polygon);
			} else if (design.body === 'chamfered') {
				const path = svg.ownerDocument.createElementNS(ns, 'path');
				path.setAttribute('d', cornerShapePath(x, y, w, w * 0.22));
				dot.replaceWith(path);
			} else if (design.body === 'rounded-tiles') {
				dot.setAttribute('rx', String(w * 0.22));
			} else if (design.body === 'pill-dots') {
				dot.setAttribute('y', String(y + h * 0.08));
				dot.setAttribute('height', String(h * 0.84));
				dot.setAttribute('rx', String(h * 0.42));
			} else if (design.body === 'vertical-bars') {
				dot.setAttribute('x', String(x + w * 0.1));
				dot.setAttribute('width', String(w * 0.8));
			} else {
				dot.setAttribute('y', String(y + h * 0.1));
				dot.setAttribute('height', String(h * 0.8));
			}
		});
	}
	decorateEyes(svg, design.eyeFrame, true);
	decorateEyes(svg, design.eyeCenter, false);
	if (design.frame === 'none') return;
	const add = (tag: string, attrs: Record<string, string | number>, parent: Element = svg) => {
		const element = svg.ownerDocument.createElementNS(ns, tag);
		for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value));
		parent.appendChild(element);
		return element;
	};
	const pad = size * 0.035,
		stroke = size * 0.014,
		height = decoratedHeight(size, design.frame);
	const labelHeight = height - size,
		top = design.frame === 'label-top' ? labelHeight : 0;
	const round = ['rounded', 'badge'].includes(design.frame) ? size * 0.065 : 0;
	const original = Array.from(svg.children).filter(
		(child) => child.tagName.toLowerCase() !== 'defs'
	);
	svg.setAttribute('width', String(size));
	svg.setAttribute('height', String(height));
	svg.setAttribute('viewBox', `0 0 ${size} ${height}`);
	const decoration = add('g', { 'data-qr-frame': design.frame });
	add('rect', { x: 0, y: 0, width: size, height, rx: round, fill: '#ffffff' }, decoration);
	if (hasFrameLabel(design.frame))
		add('rect', { x: 0, y: 0, width: size, height, rx: round, fill: design.color }, decoration);
	const core = add('g', {
		'data-qr-core': '',
		transform: `translate(${pad} ${top + pad}) scale(${1 - (2 * pad) / size})`
	});
	for (const child of original) core.appendChild(child);
	// A white panel keeps transparent QR exports legible inside a colored badge.
	const panel = svg.ownerDocument.createElementNS(ns, 'rect');
	for (const [key, value] of Object.entries({
		x: pad,
		y: top + pad,
		width: size - 2 * pad,
		height: size - 2 * pad,
		rx: round / 2,
		fill: '#ffffff'
	}))
		panel.setAttribute(key, String(value));
	svg.insertBefore(panel, core);
	if (!hasFrameLabel(design.frame)) {
		if (design.frame === 'brackets') {
			const a = stroke,
				b = size - stroke,
				length = size * 0.17;
			add('path', {
				d: `M ${a} ${a + length} V ${a} H ${a + length} M ${b - length} ${a} H ${b} V ${a + length} M ${b} ${b - length} V ${b} H ${b - length} M ${a + length} ${b} H ${a} V ${b - length}`,
				fill: 'none',
				stroke: design.color,
				'stroke-width': stroke,
				'stroke-linecap': 'round'
			});
		} else
			add('rect', {
				x: stroke / 2,
				y: stroke / 2,
				width: size - stroke,
				height: size - stroke,
				rx: round,
				fill: 'none',
				stroke: design.color,
				'stroke-width': stroke
			});
	} else {
		const caption = Array.from(design.caption.trim()).slice(0, 32).join('');
		const fontSize = Math.min(
			size * 0.065,
			(size * 0.84) / Math.max(1, Array.from(caption).length)
		);
		const text = add('text', {
			x: size / 2,
			y: design.frame === 'label-top' ? labelHeight / 2 : size + labelHeight / 2,
			'text-anchor': 'middle',
			'dominant-baseline': 'central',
			'font-family': 'Arial, Helvetica, sans-serif',
			'font-weight': '700',
			'font-size': fontSize,
			fill: design.textColor
		});
		text.textContent = caption;
	}
}

// Render the decorated SVG for every output so frame, caption and dimensions match.
export async function exportQR(
	instance: { getRawData: (extension: 'svg') => Promise<Blob | Buffer | null> },
	format: 'svg' | 'png'
): Promise<Blob> {
	const svg = await instance.getRawData('svg');
	if (!(svg instanceof Blob)) throw new Error('Generate a QR code first.');
	if (format === 'svg') return svg;
	const url = URL.createObjectURL(svg);
	try {
		const image = new Image();
		await new Promise<void>((resolve, reject) => {
			image.onload = () => resolve();
			image.onerror = () => reject(new Error('Unable to render QR image.'));
			image.src = url;
		});
		const canvas = document.createElement('canvas');
		canvas.width = image.naturalWidth;
		canvas.height = image.naturalHeight;
		const context = canvas.getContext('2d');
		if (!context) throw new Error('Image export unavailable.');
		context.drawImage(image, 0, 0);
		return await new Promise<Blob>((resolve, reject) =>
			canvas.toBlob(
				(blob) => (blob ? resolve(blob) : reject(new Error('Unable to export PNG.'))),
				'image/png'
			)
		);
	} finally {
		URL.revokeObjectURL(url);
	}
}

/// <reference lib="webworker" />
import qrcode from 'qrcode-generator';
import { parseGIF, decompressFrame } from 'gifuct-js';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import type { ArtisticRequest, ArtisticWorkerRequest } from './artistic-qr';
import { defaultArtisticStyle, type ArtisticStyle } from '../artistic-style';

const scope = self as unknown as DedicatedWorkerGlobalScope;
const MAX_GIF_FRAME_PIXELS = 16_000_000;
const MAX_GIF_DECODE_PIXELS = 180_000_000;
const MAX_FRAMES = 180;
const MAX_IMAGE_EDGE = 2000;
const IMAGE_COMPRESSION_THRESHOLD = 5 * 1024 * 1024;
const DITHER_PATTERN = [
	[0, 8, 2, 10],
	[12, 4, 14, 6],
	[3, 11, 1, 9],
	[15, 7, 13, 5]
];

function rgb(hex: string) {
	return [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
}

function ditherImage(
	context: OffscreenCanvasRenderingContext2D,
	inset: number,
	side: number,
	palette: number[][],
	threshold: number,
	contrast: number
) {
	const image = context.getImageData(inset, inset, side, side);
	const pixels = image.data;
	for (let y = 0; y < side; y++) {
		for (let x = 0; x < side; x++) {
			const index = (y * side + x) * 4;
			const luminance =
				pixels[index] * 0.2126 + pixels[index + 1] * 0.7152 + pixels[index + 2] * 0.0722;
			const cutoff = threshold + (DITHER_PATTERN[y % 4][x % 4] - 7.5) * 4;
			const adjusted = 127.5 + (luminance - 127.5) * contrast;
			const [red, green, blue] = palette[adjusted < cutoff ? 0 : 1];
			pixels[index] = red;
			pixels[index + 1] = green;
			pixels[index + 2] = blue;
		}
	}
	context.putImageData(image, inset, inset);
}

function canvas(width: number, height: number) {
	const surface = new OffscreenCanvas(width, height);
	const context = surface.getContext('2d', { willReadFrequently: true });
	if (!context) throw new Error('Your browser does not support image rendering.');
	return { surface, context };
}

async function prepareBackground(file: File) {
	const image = await createImageBitmap(file);
	try {
		const ratio = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.width, image.height));
		if (ratio === 1 && file.size <= IMAGE_COMPRESSION_THRESHOLD) return file;
		const width = Math.max(1, Math.round(image.width * ratio));
		const height = Math.max(1, Math.round(image.height * ratio));
		const { surface, context } = canvas(width, height);
		context.imageSmoothingQuality = 'high';
		context.drawImage(image, 0, 0, width, height);
		return surface.convertToBlob({ type: 'image/webp', quality: 0.9 });
	} finally {
		image.close();
	}
}

function renderer(
	text: string,
	scale: number,
	dotSize: number,
	style: ArtisticStyle,
	twoTone?: ArtisticRequest['twoTone']
) {
	const makeQR = (version: Parameters<typeof qrcode>[0]) => {
		const code = qrcode(version, 'H');
		code.addData(text, 'Byte');
		code.make();
		return code;
	};
	let qr = makeQR(0);
	const minimumVersion = twoTone?.minimumVersion ?? 0;
	if (qr.getModuleCount() < 17 + minimumVersion * 4) qr = makeQR(minimumVersion);
	const count = qr.getModuleCount();
	const version = (count - 17) / 4;
	const alignment: number[] = [];
	if (version > 1) {
		const positions = Math.floor(version / 7) + 2;
		const step =
			version === 32 ? 26 : Math.floor((version * 4 + positions * 2 + 1) / (positions * 2 - 2)) * 2;
		alignment.push(6);
		for (let i = positions - 1; i >= 1; i--) alignment.push(count - 7 - (i - 1) * step);
	}
	const baseUnit = Math.max(3, Math.min(10, Math.round(scale)));
	// A finer raster leaves enough pixels for the image around each module center.
	const unit = twoTone ? baseUnit * 2 + 1 : baseUnit;
	const size = (count + 8) * unit;
	const { surface, context } = canvas(size, size);
	const palette = twoTone ? [rgb(style.dark), rgb(style.light)] : undefined;
	const threshold = Math.min(100, Math.max(0, twoTone?.threshold ?? 50)) * 2.55;
	const contrast = Math.min(200, Math.max(50, twoTone?.contrast ?? 100)) / 100;
	const draw = (background?: OffscreenCanvas | ImageBitmap) => {
		context.fillStyle = style.light;
		context.fillRect(0, 0, size, size);
		if (background) {
			if (palette) {
				context.fillStyle = '#ffffff';
				context.fillRect(4 * unit, 4 * unit, count * unit, count * unit);
			}
			const side = Math.min(background.width, background.height);
			context.drawImage(
				background,
				(background.width - side) / 2,
				(background.height - side) / 2,
				side,
				side,
				4 * unit,
				4 * unit,
				count * unit,
				count * unit
			);
			if (palette) ditherImage(context, 4 * unit, count * unit, palette, threshold, contrast);
		}
		for (let y = 0; y < count; y++)
			for (let x = 0; x < count; x++) {
				const finderArea =
					(x < 8 && y < 8) || (x >= count - 8 && y < 8) || (x < 8 && y >= count - 8);
				// Draw the entire finder and its white separator below as rounded shapes.
				if (background && !palette && finderArea) continue;
				// Both module colors need contrast against a photo; use smaller light dots.
				const dark = qr.isDark(y, x);
				const aligned = alignment.some((cx) =>
					alignment.some(
						(cy) =>
							!(
								(cx === 6 && cy === 6) ||
								(cx === 6 && cy === count - 7) ||
								(cx === count - 7 && cy === 6)
							) &&
							Math.abs(x - cx) <= 2 &&
							Math.abs(y - cy) <= 2
					)
				);
				// Finder patterns plus their one-module separators occupy 8×8 areas.
				// Row/column 8 contain format/data modules, which should use the dot style.
				const structural =
					(x < 8 && y < 8) ||
					(x >= count - 8 && y < 8) ||
					(x < 8 && y >= count - 8) ||
					x === 6 ||
					y === 6 ||
					aligned;
				const width =
					!background || structural ? unit : Math.max(2, Math.ceil(unit * (dark ? 0.65 : 0.5)));
				const offset = Math.floor((unit - width) / 2);
				context.fillStyle = dark ? style.dark : style.light;
				if (background && palette) {
					// Use odd widths so the scan sample stays at the center of the module.
					const radius = Math.max(1, Math.round((unit * dotSize) / 360 - 0.5));
					const core = structural ? unit : radius * 2 + 1;
					const inset = (unit - core) / 2;
					context.fillRect((x + 4) * unit + inset, (y + 4) * unit + inset, core, core);
				} else if (background) {
					// Keep alignment/timing modules large, but use circles throughout.
					// Version information uses the selected data-dot size as well.
					// These patterns become numerous in high-version (dense) QR codes.
					context.beginPath();
					context.arc(
						(x + 4.5) * unit,
						(y + 4.5) * unit,
						structural ? unit / 2 : ((width / 2) * dotSize) / 100,
						0,
						Math.PI * 2
					);
					context.fill();
				} else context.fillRect((x + 4) * unit + offset, (y + 4) * unit + offset, width, width);
			}
		if (!palette) {
			// Keep the standard 7:5:3 finder proportions with rounded frames and round centers.
			for (const [column, row] of [
				[0, 0],
				[count - 7, 0],
				[0, count - 7]
			]) {
				const left = (column + 4) * unit;
				const top = (row + 4) * unit;
				const rounded = (x: number, y: number, side: number, radius: number) => {
					context.beginPath();
					context.roundRect(x, y, side, side, radius);
					context.fill();
				};
				context.fillStyle = style.light;
				context.beginPath();
				context.roundRect(
					left - unit,
					top - unit,
					9 * unit,
					9 * unit,
					(style.frame === 'square' ? 0 : style.frame === 'circle' ? 4.5 : 2.5) * unit
				);
				context.fill();
				context.fillStyle = style.frameColor;
				rounded(
					left,
					top,
					7 * unit,
					(style.frame === 'square' ? 0 : style.frame === 'circle' ? 3.5 : 1.5) * unit
				);
				context.fillStyle = style.light;
				rounded(
					left + unit,
					top + unit,
					5 * unit,
					(style.frame === 'square' ? 0 : style.frame === 'circle' ? 2.5 : 1) * unit
				);
				context.fillStyle = style.centerColor;
				rounded(
					left + 2 * unit,
					top + 2 * unit,
					3 * unit,
					style.center === 'circle' ? 1.5 * unit : 0
				);
			}
		}
		return surface;
	};
	return { draw, context, size, palette };
}

async function generate(request: ArtisticRequest) {
	if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined')
		throw new Error('Please use a current browser that supports background image processing.');
	if (!request.text.trim() || request.text.length > 2000)
		throw new Error('Enter a link or text of up to 2000 characters.');
	qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
	const style = request.style ?? defaultArtisticStyle;
	if (
		![style.dark, style.light, style.frameColor, style.centerColor].every((color) =>
			/^#[0-9a-f]{6}$/i.test(color)
		)
	)
		throw new Error('Choose valid QR colors.');
	const render = renderer(
		request.text,
		request.scale,
		Math.max(25, Math.min(100, request.dotSize ?? 62.68)),
		style,
		request.background ? request.twoTone : undefined
	);
	if (!request.background) return render.draw().convertToBlob({ type: 'image/png' });
	const response = await fetch(request.background);
	const blob = await response.blob();
	if (!request.animated) {
		const image = await createImageBitmap(blob);
		try {
			return await render.draw(image).convertToBlob({ type: 'image/png' });
		} finally {
			image.close();
		}
	}
	scope.postMessage({ progress: 'Preparing your GIF background…' });
	const parsed = parseGIF(await blob.arrayBuffer());
	const { width, height } = parsed.lsd;
	const frames = parsed.frames.filter((frame) => 'image' in frame);
	if (!width || !height || !frames.length) throw new Error('This GIF has no usable frames.');
	if (frames.length > MAX_FRAMES) throw new Error('Choose a GIF with up to 180 frames.');

	let decodePixels = 0;
	for (const {
		image: { descriptor: bounds }
	} of frames) {
		if (
			!bounds.width ||
			!bounds.height ||
			bounds.left + bounds.width > width ||
			bounds.top + bounds.height > height
		)
			throw new Error('GIF contains an invalid frame. Try another file.');
		const framePixels = bounds.width * bounds.height;
		decodePixels += framePixels;
		if (framePixels > MAX_GIF_FRAME_PIXELS || decodePixels > MAX_GIF_DECODE_PIXELS)
			throw new Error(
				'This animation has too many pixels to decode. Try a shorter GIF or lower resolution.'
			);
	}

	// Composite only the square crop needed by the QR, at its output resolution or smaller.
	const sourceSide = Math.min(width, height);
	const side = Math.min(sourceSide, render.size);
	const ratio = side / sourceSide;
	const cropX = (width - sourceSide) / 2;
	const cropY = (height - sourceSide) / 2;
	const { surface, context } = canvas(side, side);
	const encoder = GIFEncoder();
	// GIF repeat: -1 means play once, 0 forever, positive values repeat that many times.
	const extension = parsed.frames.find(
		(frame) => 'application' in frame && frame.application.id.startsWith('NETSCAPE')
	);
	const application = extension && 'application' in extension ? extension.application : undefined;
	const blocks = application?.blocks;
	const repeat = blocks && blocks.length >= 3 ? blocks[1] | (blocks[2] << 8) : -1;
	const bg = parsed.gct?.[parsed.lsd.backgroundColorIndex];
	const clear = () => {
		context.clearRect(0, 0, side, side);
		const first = frames[0].gce;
		if (
			bg &&
			!(
				first?.extras.transparentColorGiven &&
				first.transparentColorIndex === parsed.lsd.backgroundColorIndex
			)
		) {
			context.fillStyle = `rgb(${bg[0]},${bg[1]},${bg[2]})`;
			context.fillRect(0, 0, side, side);
		}
	};
	clear();
	for (let i = 0; i < frames.length; i++) {
		const bounds = frames[i].image.descriptor;
		const x = Math.round((bounds.left - cropX) * ratio);
		const y = Math.round((bounds.top - cropY) * ratio);
		const patchWidth = Math.round((bounds.left + bounds.width - cropX) * ratio) - x;
		const patchHeight = Math.round((bounds.top + bounds.height - cropY) * ratio) - y;
		const frame = decompressFrame(frames[i], parsed.gct, true);
		const before = frame.disposalType === 3 ? context.getImageData(0, 0, side, side) : null;
		const patch = canvas(frame.dims.width, frame.dims.height);
		patch.context.putImageData(
			new ImageData(new Uint8ClampedArray(frame.patch), frame.dims.width, frame.dims.height),
			0,
			0
		);
		context.drawImage(patch.surface, x, y, patchWidth, patchHeight);
		render.draw(surface);
		const rgba = render.context.getImageData(0, 0, render.size, render.size).data;
		const palette = render.palette ?? quantize(rgba, 256);
		const delay = frames[i].gce ? frames[i].gce.delay * 10 : 100;
		encoder.writeFrame(applyPalette(rgba, palette), render.size, render.size, {
			palette,
			delay,
			repeat,
			dispose: 1
		});
		if (frame.disposalType === 2) {
			context.clearRect(x, y, patchWidth, patchHeight);
			if (bg && frame.transparentIndex !== parsed.lsd.backgroundColorIndex) {
				context.fillStyle = `rgb(${bg[0]},${bg[1]},${bg[2]})`;
				context.fillRect(x, y, patchWidth, patchHeight);
			}
		} else if (before) context.putImageData(before, 0, 0);
		scope.postMessage({ progress: `Rendering GIF frame ${i + 1} of ${frames.length}…` });
	}
	encoder.finish();
	return new Blob([new Uint8Array(encoder.bytes())], { type: 'image/gif' });
}

scope.onmessage = async ({ data }: MessageEvent<ArtisticWorkerRequest>) => {
	try {
		const blob =
			'backgroundFile' in data
				? await prepareBackground(data.backgroundFile)
				: await generate(data);
		scope.postMessage({ blob });
	} catch (error) {
		scope.postMessage({
			error: error instanceof Error ? error.message : 'Unable to generate this QR code.'
		});
	}
};

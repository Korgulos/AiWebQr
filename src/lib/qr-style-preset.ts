import { bodyShapes, eyeFrameShapes, eyeShapes, qrFrames, type FrameStyle } from './qr-design';

const color = (value: unknown): value is string =>
	typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value);
const flag = (value: unknown): value is boolean => typeof value === 'boolean';
const angle = (value: unknown): value is number =>
	typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 360;
const oneOf =
	<T extends string>(options: readonly T[]) =>
	(value: unknown): value is T =>
		typeof value === 'string' && options.some((option) => option === value);

const fields = {
	mainColor: color,
	backgroundColor: color,
	transparent: flag,
	useGradient: flag,
	gradientColor1: color,
	gradientColor2: color,
	gradientType: oneOf(['linear', 'radial'] as const),
	gradientRotation: angle,
	customEyes: flag,
	eyeFrameColor: color,
	eyeBallColor: color,
	eyeFrameMode: oneOf(['solid', 'linear', 'radial'] as const),
	eyeBallMode: oneOf(['solid', 'linear', 'radial'] as const),
	eyeFrameEndColor: color,
	eyeBallEndColor: color,
	eyeFrameRotation: angle,
	eyeBallRotation: angle,
	bodyStyle: oneOf(bodyShapes),
	outerFrame: oneOf<FrameStyle>(qrFrames.map((frame) => frame.id)),
	frameColor: color,
	frameCaption: (value: unknown): value is string =>
		typeof value === 'string' && value.length <= 32 && !value.includes('\0'),
	frameStyle: oneOf(eyeFrameShapes),
	ballStyle: oneOf(eyeShapes)
};

type CheckedType<T> = T extends (value: unknown) => value is infer U ? U : never;
export type QRStyle = { [K in keyof typeof fields]: CheckedType<(typeof fields)[K]> };
export type QRStylePreset = { id: string; name: string; design: QRStyle };

export function parseQRStyle(input: unknown): QRStyle | null {
	if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
	const preset = input as Record<string, unknown>;
	const source = preset.frameStyle === 'star' ? { ...preset, frameStyle: 'square' } : preset;
	const entries = Object.entries(fields);
	if (!entries.every(([key, validate]) => Object.hasOwn(source, key) && validate(source[key]))) {
		return null;
	}
	return Object.fromEntries(entries.map(([key]) => [key, source[key]])) as QRStyle;
}

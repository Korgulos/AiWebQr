export const maxSitePagePath = 240;

export function sitePagePath(value: string) {
	const trimmed = value.trim();
	const withoutTrailing = trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed;
	const path = withoutTrailing.startsWith('/') ? withoutTrailing : '/' + withoutTrailing;
	return path.length <= maxSitePagePath && /^(?:\/[a-z0-9]+(?:[-_][a-z0-9]+)*)+$/.test(path)
		? path
		: null;
}
export const newsTitle = 'QR Code Guides | QR Gen Me';
export const newsDescription =
	'Practical guides on making QR codes, preparing them for print, and managing editable QR campaigns.';

export const articleBlockLabels = {
	heading: 'Section heading',
	subheading: 'Subheading',
	paragraph: 'Paragraph',
	image: 'Image'
} as const;

export type ArticleBlock =
	| { type: 'heading' | 'subheading' | 'paragraph'; text: string }
	| { type: 'image'; url: string; alt: string; caption: string };

export const maxArticleBlocks = 80;
export const maxArticleBlockData = 200_000;

export function imageUrl(value: string) {
	if (!value.trim() || value.length > 2048) return null;
	try {
		const url = new URL(value.trim());
		return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
	} catch {
		return null;
	}
}

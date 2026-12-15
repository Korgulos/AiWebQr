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
	image: 'Image',
	list: 'List',
	table: 'Table'
} as const;

export type ArticleListBlock = { type: 'list'; ordered: boolean; items: string[] };
export type ArticleTableBlock = { type: 'table'; headers: string[]; rows: string[][] };

export type ArticleBlock =
	| { type: 'heading' | 'subheading' | 'paragraph'; text: string }
	| { type: 'image'; url: string; alt: string; caption: string }
	| ArticleListBlock
	| ArticleTableBlock;

export type ArticleCover = { source: 'article' | 'custom'; url: string };

export const maxArticleBlocks = 80;
export const maxArticleBlockData = 200_000;
export const maxArticleListItems = 50;
export const maxArticleListItemLength = 1000;
export const maxArticleTableColumns = 12;
export const maxArticleTableRows = 50;
export const maxArticleTableCellLength = 500;

export function articleLinkUrl(value: string) {
	const address = value.trim();
	if (!address || address.length > 2048 || /[\s\\\u0000-\u001f\u007f]/.test(address)) return null;

	const base = new URL('https://www.qr-gen-me.com');
	try {
		if (address.startsWith('#')) return address;
		if (address.startsWith('/') && !address.startsWith('//')) {
			const url = new URL(address, base);
			return url.origin === base.origin ? address : null;
		}
		if (!/^https?:\/\//i.test(address)) return null;
		const url = new URL(address);
		return !url.username && !url.password ? url.href : null;
	} catch {
		return null;
	}
}

export function articleParagraphParts(text: string) {
	const parts: { text: string; href?: string }[] = [];
	let previousEnd = 0;
	for (const match of text.matchAll(/\[([^\[\]\r\n]+)\]\(([^()\s]+)\)/g)) {
		const [source, label, address] = match;
		const href = articleLinkUrl(address);
		if (!href || !label.trim()) continue;
		if (match.index > previousEnd) parts.push({ text: text.slice(previousEnd, match.index) });
		parts.push({ text: label, href });
		previousEnd = match.index + source.length;
	}
	if (previousEnd < text.length) parts.push({ text: text.slice(previousEnd) });
	return parts;
}

export function imageUrl(value: string) {
	if (!value.trim() || value.length > 2048) return null;
	try {
		const url = new URL(value.trim());
		return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
	} catch {
		return null;
	}
}

export function articleCoverUrl(
	cover: string | null | undefined,
	firstImage: string | null | undefined
) {
	return imageUrl(cover ?? '') ?? imageUrl(firstImage ?? '');
}

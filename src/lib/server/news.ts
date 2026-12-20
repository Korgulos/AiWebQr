import { error, redirect } from '@sveltejs/kit';
import { db } from './db';
import {
	imageUrl,
	maxArticleBlockData,
	maxArticleBlocks,
	maxArticleListItems,
	maxArticleListItemLength,
	maxArticleTableColumns,
	maxArticleTableRows,
	maxArticleTableCellLength,
	type ArticleBlock,
	type ArticleCover
} from '$lib/news';

export type NewsPage = {
	id: string;
	path: string;
	title: string;
	description: string;
	blocks: ArticleBlock[];
	cover: ArticleCover | null;
	published_at: Date | null;
	updated_at: Date;
};

export async function canManageSite(user: App.Locals['user']) {
	if (!user) return false;
	const [admin] = await db.query<{ is_admin: boolean }>(
		'SELECT is_admin FROM users WHERE user_id = $1',
		[user.user_id]
	);
	return admin?.is_admin === true;
}

export async function requireSiteAdmin(user: App.Locals['user']) {
	if (!user) redirect(303, '/login?returnTo=%2Fadmin');
	if (!(await canManageSite(user))) error(403, 'Site administrator access is required.');
}

export function newsPages(publishedOnly: boolean) {
	return db.query<Omit<NewsPage, 'blocks' | 'cover'>>(
		publishedOnly
			? `SELECT slug AS id, path, title, description, published_at, updated_at FROM blog_posts
			   WHERE published_at IS NOT NULL ORDER BY published_at DESC, path`
			: `SELECT slug AS id, path, title, description, published_at, updated_at FROM blog_posts
			   ORDER BY COALESCE(published_at, updated_at) DESC, path`
	);
}

function legacyBlocks(body: string): ArticleBlock[] {
	return body
		.trim()
		.split(/\n\s*\n/)
		.flatMap((block): ArticleBlock[] => {
			const heading = /^##[ \t]+([^\n]+)(?:\n([\s\S]*))?$/.exec(block);
			if (!heading) return [{ type: 'paragraph', text: block }];
			const blocks: ArticleBlock[] = [{ type: 'heading', text: heading[1] }];
			if (heading[2]) blocks.push({ type: 'paragraph', text: heading[2] });
			return blocks;
		});
}

export async function newsPage(key: { id: string } | { path: string }) {
	const [page] = await db.query<
		Omit<NewsPage, 'blocks'> & { blocks: ArticleBlock[] | null; body: string | null }
	>(
		`SELECT slug AS id, path, title, description, blocks, cover, body, published_at, updated_at FROM blog_posts
		 WHERE ${'id' in key ? 'slug = $1' : 'path = $1 AND published_at IS NOT NULL'}`,
		['id' in key ? key.id : key.path]
	);
	if (!page) return;
	const { body, ...rest } = page;
	return { ...rest, blocks: page.blocks ?? legacyBlocks(body ?? '') };
}

export function parseArticleBlocks(raw: FormDataEntryValue | null, publish: boolean) {
	if (typeof raw !== 'string' || raw.length > maxArticleBlockData) return null;
	let input: unknown;
	try {
		input = JSON.parse(raw);
	} catch {
		return null;
	}
	if (!Array.isArray(input) || input.length > maxArticleBlocks || (publish && input.length === 0))
		return null;
	const blocks: ArticleBlock[] = [];
	for (const value of input) {
		if (!value || typeof value !== 'object') return null;
		if (value.type === 'image') {
			if (
				typeof value.url !== 'string' ||
				typeof value.alt !== 'string' ||
				typeof value.caption !== 'string'
			)
				return null;
			const url = imageUrl(value.url);
			if (
				(!url && (value.url.trim() || publish)) ||
				value.alt.length > 250 ||
				value.caption.length > 500 ||
				(publish && !value.alt.trim())
			)
				return null;
			blocks.push({
				type: 'image',
				url: url ?? '',
				alt: value.alt.trim(),
				caption: value.caption.trim()
			});
		} else if (value.type === 'list') {
			if (
				typeof value.ordered !== 'boolean' ||
				!Array.isArray(value.items) ||
				value.items.length > maxArticleListItems
			)
				return null;
			if (
				value.items.some(
					(item: unknown) => typeof item !== 'string' || item.length > maxArticleListItemLength
				)
			)
				return null;
			const items = value.items.map((item: string) => item.trim());
			if (publish && (!items.length || items.some((item: string) => !item))) return null;
			blocks.push({ type: 'list', ordered: value.ordered, items });
		} else if (value.type === 'table') {
			if (!Array.isArray(value.headers) || !Array.isArray(value.rows)) return null;
			if (value.headers.length > maxArticleTableColumns || value.rows.length > maxArticleTableRows)
				return null;
			if (
				value.headers.some(
					(header: unknown) =>
						typeof header !== 'string' || header.length > maxArticleTableCellLength
				)
			)
				return null;
			for (const row of value.rows) {
				if (
					!Array.isArray(row) ||
					row.length !== value.headers.length ||
					row.some(
						(cell: unknown) => typeof cell !== 'string' || cell.length > maxArticleTableCellLength
					)
				)
					return null;
			}
			const headers = value.headers.map((header: string) => header.trim());
			const rows = value.rows.map((row: string[]) => row.map((cell) => cell.trim()));
			if (publish && (!headers.length || headers.some((header: string) => !header) || !rows.length))
				return null;
			blocks.push({ type: 'table', headers, rows });
		} else {
			if (
				!['heading', 'subheading', 'paragraph'].includes(value.type) ||
				typeof value.text !== 'string'
			)
				return null;
			if (
				value.text.length > (value.type === 'paragraph' ? 30000 : 300) ||
				(publish && !value.text.trim())
			)
				return null;
			blocks.push({ type: value.type, text: value.text.trim() });
		}
	}
	return blocks;
}

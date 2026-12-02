import { randomUUID } from 'node:crypto';
import { error, fail, redirect } from '@sveltejs/kit';
import { newsPage, newsPages, parseArticleBlocks, requireSiteAdmin } from '$lib/server/news';
import { managedPagePath } from '$lib/server/site-page-path';
import { db } from '$lib/server/db';
import { imageUrl, type ArticleCover } from '$lib/news';
import type { Actions, PageServerLoad } from './$types';

const editorUrl = (id: string) => `/admin?edit=${encodeURIComponent(id)}`;

export const load: PageServerLoad = async ({ locals, url }) => {
	await requireSiteAdmin(locals.user);
	const id = url.searchParams.get('edit');
	const [pages, page] = await Promise.all([
		newsPages(false),
		id === null ? null : newsPage({ id })
	]);
	if (id !== null && !page) error(404, 'Page not found.');
	return { pages, page: page ?? null };
};

export const actions: Actions = {
	default: async ({ locals, request, url }) => {
		await requireSiteAdmin(locals.user);
		const form = await request.formData();
		const field = (name: string, max: number) => {
			const value = form.get(name);
			return typeof value === 'string' ? value.trim().slice(0, max + 1) : '';
		};
		const editing = url.searchParams.get('edit');
		const intent = form.get('intent');
		if (editing !== null && intent === 'delete') {
			const removed = await db.query('DELETE FROM blog_posts WHERE slug = $1 RETURNING slug', [
				editing
			]);
			if (!removed.length) error(404, 'Page not found.');
			redirect(303, '/admin');
		}
		if (editing !== null && intent === 'unpublish') {
			const changed = await db.query(
				'UPDATE blog_posts SET published_at = NULL, updated_at = now() WHERE slug = $1 RETURNING slug',
				[editing]
			);
			if (!changed.length) error(404, 'Page not found.');
			redirect(303, editorUrl(editing));
		}
		const rawPath = form.get('path');
		const rawBlocks = form.get('blocks');
		const blocks = parseArticleBlocks(rawBlocks, false);
		const coverSource = form.get('coverSource');
		const coverUrl = field('coverUrl', 2048);
		const cover: ArticleCover | null =
			coverSource === 'article' || coverSource === 'custom'
				? { source: coverSource, url: coverUrl }
				: null;
		const values = {
			path: typeof rawPath === 'string' ? rawPath.trim() : '',
			title: field('title', 120),
			description: field('description', 160),
			blocks,
			cover
		};
		if (intent !== 'save' && intent !== 'publish')
			return fail(400, { message: 'Choose a page action.', values });
		const { path, error: pathError } = managedPagePath(values.path);
		if (!path) return fail(400, { message: pathError, values });
		if (
			!values.title ||
			values.title.length > 120 ||
			!values.description ||
			values.description.length > 160 ||
			!blocks
		) {
			return fail(400, {
				message:
					'Enter a title and search description. Check the lengths and image URLs in your blocks.',
				values
			});
		}
		if (cover) {
			const address = imageUrl(cover.url);
			if (
				!address ||
				(cover.source === 'article' &&
					!blocks.some((block) => block.type === 'image' && block.url === address))
			) {
				return fail(400, {
					message: 'Select an image from the article or enter a valid HTTPS cover image URL.',
					values
				});
			}
			cover.url = address;
		}
		const complete = Boolean(parseArticleBlocks(rawBlocks, true));
		const incomplete =
			'Complete all blocks and add alternate text for each image before publishing.';
		if (intent === 'publish' && !complete) return fail(400, { message: incomplete, values });

		const id = editing ?? randomUUID();
		const params = [
			id,
			path,
			values.title,
			values.description,
			JSON.stringify(blocks),
			cover ? JSON.stringify(cover) : null,
			intent === 'publish'
		];
		try {
			const changed =
				editing === null
					? await db.query(
							`INSERT INTO blog_posts (slug, path, title, description, blocks, cover, published_at)
							 VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, CASE WHEN $7 THEN now() END) RETURNING slug`,
							params
						)
					: await db.query(
							`UPDATE blog_posts SET path = $2, title = $3, description = $4, blocks = $5::jsonb,
							 cover = $6::jsonb, body = NULL, updated_at = now(),
							 published_at = CASE WHEN $7 THEN COALESCE(published_at, now()) ELSE published_at END
							 WHERE slug = $1 AND (published_at IS NULL OR $8::boolean) RETURNING slug`,
							[...params, complete]
						);
			if (!changed.length) {
				if (!(await newsPage({ id }))) error(404, 'Page not found.');
				return fail(400, { message: incomplete, values });
			}
		} catch (cause) {
			const databaseError = cause as { code?: string; constraint?: string };
			if (databaseError.code === '23505' && databaseError.constraint === 'blog_posts_path_key') {
				return fail(409, { message: 'That page path is already in use.', values });
			}
			throw cause;
		}
		redirect(303, editorUrl(id));
	}
};

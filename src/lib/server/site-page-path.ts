import { db } from './db';
import { sitePagePath } from '$lib/news';
import { qrTools } from '$lib/qr-tools';

const exactRoutes = new Set(qrTools.map(({ slug }) => '/' + slug));
const reservedPrefixes = new Set(['/api', '/admin', '/_app']);

// Vite expands these key-only globs to file paths without importing route code or assets.
for (const routeFile of Object.keys(
	import.meta.glob('/src/routes/**/+{page.svelte,server.ts,server.js}')
)) {
	const segments = routeFile
		.slice('/src/routes/'.length)
		.split('/')
		.slice(0, -1)
		.filter((segment) => !segment.startsWith('('));
	const dynamic = segments.findIndex((segment) => segment.includes('['));
	if (dynamic < 0) exactRoutes.add('/' + segments.join('/'));
	else if (dynamic > 0) reservedPrefixes.add('/' + segments.slice(0, dynamic).join('/'));
}
for (const asset of Object.keys(import.meta.glob('/static/**/*'))) {
	reservedPrefixes.add('/' + asset.split('/')[2]);
}

export function managedPagePath(value: string) {
	const path = sitePagePath(value);
	if (!path)
		return {
			error:
				'Enter a path like /guides/qr/flyers using lowercase letters, numbers, hyphens or underscores.'
		};
	if (
		exactRoutes.has(path) ||
		[...reservedPrefixes].some((prefix) => path === prefix || path.startsWith(prefix + '/'))
	) {
		return { error: 'That address is reserved by an existing part of the site.' };
	}
	return { path };
}

export async function pagePathInUse(path: string, id: string | null) {
	const [existing] = await db.query(
		'SELECT 1 FROM blog_posts WHERE path = $1 AND slug IS DISTINCT FROM $2',
		[path, id]
	);
	return Boolean(existing);
}

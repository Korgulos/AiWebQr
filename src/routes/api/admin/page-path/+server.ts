import { json } from '@sveltejs/kit';
import { canManageSite } from '$lib/server/news';
import { managedPagePath, pagePathInUse } from '$lib/server/site-page-path';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) return json({ error: 'Sign in to check a page path.' }, { status: 401 });
	if (!(await canManageSite(locals.user)))
		return json({ error: 'Site administrator access is required.' }, { status: 403 });
	const result = managedPagePath(url.searchParams.get('path') ?? '');
	if (!result.path) return json(result, { status: 400 });
	if (await pagePathInUse(result.path, url.searchParams.get('editing'))) {
		return json({ error: 'That page path is already in use.' }, { status: 409 });
	}
	return json({ path: result.path });
};

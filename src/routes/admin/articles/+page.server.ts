import { newsPages, requireSiteAdmin } from '$lib/server/news';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	await requireSiteAdmin(locals.user);
	setHeaders({ 'Cache-Control': 'private, no-store' });
	return { articles: await newsPages(false) };
};

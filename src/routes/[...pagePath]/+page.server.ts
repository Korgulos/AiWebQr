import { error } from '@sveltejs/kit';
import { articleCoverUrl } from '$lib/news';
import { newsPage } from '$lib/server/news';
import { managedPagePath } from '$lib/server/site-page-path';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, setHeaders }) => {
	const { path } = managedPagePath(url.pathname);
	const post = path === url.pathname ? await newsPage({ path }) : undefined;
	if (!post) {
		setHeaders({ 'Cache-Control': 'private, no-store' });
		error(404, 'Page not found.');
	}
	const images = post.blocks.filter((block) => block.type === 'image');
	const coverUrl = articleCoverUrl(post.cover?.url, images.find((image) => image.url)?.url);
	const coverImage = coverUrl
		? {
				url: coverUrl,
				alt: images.find((image) => image.url === coverUrl)?.alt || `Cover image for ${post.title}`
			}
		: null;
	return { post, coverImage };
};

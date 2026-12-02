import { imageUrl } from '$lib/news';
import { db } from '$lib/server/db';
import { canManageSite, type NewsPage } from '$lib/server/news';
import type { PageServerLoad } from './$types';

type GuideCard = Pick<NewsPage, 'id' | 'path' | 'title' | 'description'> & {
	cover_url: string | null;
	first_image_url: string | null;
};

export const load: PageServerLoad = async ({ locals }) => {
	const [posts, canEdit] = await Promise.all([
		db.query<GuideCard>(
			`SELECT slug AS id, path, title, description,
			        cover->>'url' AS cover_url,
			        jsonb_path_query_first(blocks, '$[*] ? (@.type == "image" && @.url != "")')->>'url' AS first_image_url
			   FROM blog_posts
			  WHERE published_at IS NOT NULL
			  ORDER BY published_at DESC, path`
		),
		canManageSite(locals.user)
	]);
	return {
		posts: posts.map(({ cover_url, first_image_url, ...post }) => ({
			...post,
			cover: imageUrl(cover_url ?? '') ?? imageUrl(first_image_url ?? '') ?? '/og/home.png'
		})),
		canEdit
	};
};

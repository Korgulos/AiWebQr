import { qrTools } from '$lib/qr-tools';
import { newsPages } from '$lib/server/news';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
	const articles = await newsPages(true);
	const paths = [
		'/',
		'/arte-qr-gen',
		'/pricing',
		'/privacy',
		'/cookies',
		'/guides',
		'/signup',
		...qrTools.map((tool) => `/${tool.slug}`)
	];
	const urls = [
		...paths.map((path) => `<url><loc>https://www.qr-gen-me.com${path}</loc></url>`),
		...articles.map(
			({ path, updated_at }) =>
				`<url><loc>https://www.qr-gen-me.com${path}</loc><lastmod>${updated_at.toISOString()}</lastmod></url>`
		)
	];
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`,
		{
			headers: {
				'Content-Type': 'application/xml; charset=utf-8',
				'Cache-Control': 'public, max-age=300'
			}
		}
	);
};

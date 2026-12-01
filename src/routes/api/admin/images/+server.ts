import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { put } from '@vercel/blob';
import { randomUUID } from 'node:crypto';
import { canManageSite } from '$lib/server/news';
import { MAX_MEDIA_BYTES, mediaSignature } from '$lib/media-upload';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) return json({ error: 'Sign in to upload an image.' }, { status: 401 });
	if (!(await canManageSite(locals.user)))
		return json({ error: 'Site administrator access is required.' }, { status: 403 });
	if (!env.BLOB_READ_WRITE_TOKEN)
		return json(
			{ error: 'Image uploads are unavailable. You can use an HTTPS image URL.' },
			{ status: 503 }
		);
	const reader = request.body?.getReader();
	if (!reader) return json({ error: 'Choose an image.' }, { status: 400 });
	const chunks: Uint8Array[] = [];
	let size = 0;
	try {
		while (true) {
			const { value, done } = await reader.read();
			if (done) break;
			size += value.length;
			if (size > MAX_MEDIA_BYTES) {
				await reader.cancel();
				return json({ error: 'Maximum file size is 3 MB.' }, { status: 413 });
			}
			chunks.push(value);
		}
		const bytes = Buffer.concat(chunks);
		const format = mediaSignature(bytes, 'gallery');
		if (!format) return json({ error: 'Choose a valid PNG, JPEG or WebP image.' }, { status: 400 });
		const blob = await put(`news/${randomUUID()}.${format.extension}`, bytes, {
			access: 'public',
			token: env.BLOB_READ_WRITE_TOKEN,
			contentType: format.mime
		});
		return json({ url: blob.url }, { status: 201 });
	} catch {
		return json({ error: 'Could not upload the image. Please try again.' }, { status: 502 });
	}
};

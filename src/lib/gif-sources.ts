export function parseGifLink(value: string): { url: URL; giphyId: string | null } {
	let url: URL;
	try {
		url = new URL(value.trim());
	} catch {
		throw new Error('Paste a complete HTTPS link to a GIF.');
	}
	if (url.protocol !== 'https:' || url.username || url.password) {
		throw new Error('Use an HTTPS GIF link without embedded login details.');
	}
	const giphyPage = ['giphy.com', 'www.giphy.com'].includes(url.hostname);
	if (!giphyPage) return { url, giphyId: null };
	const match = url.pathname.match(/^\/(?:gifs|stickers)\/([a-zA-Z0-9-]+)\/?$/);
	if (!match)
		throw new Error('This is a GIPHY collection page. Open a GIF and copy its GIF link instead.');
	return { url, giphyId: match[1].split('-').at(-1)! };
}

export async function fetchGifBlob(
	url: string,
	signal: AbortSignal,
	fetcher: typeof fetch = fetch
): Promise<Blob> {
	// Fetch in the browser without cookies; no server proxy or media storage.
	const response = await fetcher(url, {
		signal,
		credentials: 'omit',
		referrerPolicy: 'no-referrer',
		cache: 'no-store'
	});
	if (!response.ok)
		throw new Error('This GIF could not be loaded. Try another GIF link or upload the file.');
	const blob = await response.blob();
	const signature = await blob.slice(0, 6).text();
	if (signature !== 'GIF87a' && signature !== 'GIF89a') {
		throw new Error(
			'This is a webpage or another file type. Copy the direct GIF link, or upload the GIF file.'
		);
	}
	return blob.slice(0, blob.size, 'image/gif');
}

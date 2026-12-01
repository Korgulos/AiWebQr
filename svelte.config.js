import autoAdapter from '@sveltejs/adapter-auto';
import nodeAdapter from '@sveltejs/adapter-node';
import vercelAdapter from '@sveltejs/adapter-vercel';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),

	kit: {
		adapter: process.env.RENDER === 'true'
			? nodeAdapter()
			: process.env.VERCEL === '1'
				? vercelAdapter()
				: autoAdapter(),
		env: {
			dir: '.',
			publicPrefix: 'PUBLIC_',
			privatePrefix: ''
		}
	}
};

export default config;

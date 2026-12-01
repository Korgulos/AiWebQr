<script lang="ts">
	import ArticleBlocks from '$lib/elements/article-blocks.svelte';
	import Nav from '$lib/elements/nav/nav.svelte';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
	const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' });
</script>

<svelte:head><title>{data.post.title} | QR Gen Me</title></svelte:head>
<Nav />
<main class="bg-white text-slate-900">
	<article class="mx-auto max-w-3xl px-5 py-12 sm:py-20">
		<a href="/guides" class="font-semibold text-indigo-700 underline underline-offset-4"
			>All QR code guides</a
		>
		<header class="mt-7 border-b border-slate-200 pb-8">
			<h1 class="text-4xl font-bold tracking-tight sm:text-5xl">{data.post.title}</h1>
			<p class="mt-5 text-xl leading-8 text-slate-600">{data.post.description}</p>
			{#if data.post.published_at}
				<time
					class="mt-5 block text-sm text-slate-500"
					datetime={data.post.published_at.toISOString()}
					>{dateFormat.format(data.post.published_at)}</time
				>
			{/if}
		</header>
		<div class="mt-8"><ArticleBlocks blocks={data.post.blocks} /></div>
		<aside class="mt-12 rounded-2xl bg-indigo-50 p-6 sm:p-8" aria-labelledby="campaign-cta">
			<h2 id="campaign-cta" class="text-2xl font-bold">Give your next QR code an editable link</h2>
			<p class="mt-3 leading-7 text-slate-700">
				Create a campaign and update where the code sends visitors after your artwork has gone to
				print.
			</p>
			<a
				class="mt-5 inline-block rounded-lg bg-indigo-700 px-5 py-3 font-semibold text-white hover:bg-indigo-800"
				href={data.user ? '/' : '/signup'}
				>{data.user ? 'Open your workspace' : 'Create a free account'}</a
			>
		</aside>
	</article>
</main>

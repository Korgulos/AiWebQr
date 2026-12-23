<script lang="ts">
	import ArticleBlocks from '$lib/elements/article-blocks.svelte';
	import Nav from '$lib/elements/nav/nav.svelte';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
	let navHeight = $state(81);
	const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' });
	const hasContents = $derived(
		data.post.blocks.some(
			(block) =>
				(block.type === 'heading' || block.type === 'subheading') && block.text.trim().length > 0
		)
	);
</script>

<svelte:head><title>{data.post.title} | QR Gen Me</title></svelte:head>
<div class="sticky top-0 z-40" bind:offsetHeight={navHeight}>
	<Nav />
</div>
<main
	id="main-content"
	tabindex="-1"
	class="bg-white text-slate-900"
	class:winter-backdrop={data.winterHoliday}
	style:--article-nav-height={`${navHeight}px`}
>
	<article
		class={hasContents
			? 'mx-auto max-w-6xl px-5 py-12 sm:py-20'
			: 'mx-auto max-w-3xl px-5 py-12 sm:py-20'}
	>
		<a href="/guides" class="font-semibold text-indigo-700 underline underline-offset-4"
			>All QR code guides</a
		>
		<header class="mt-7 border-b border-slate-200 pb-8">
			<h1 class="max-w-4xl text-4xl font-bold tracking-tight sm:text-5xl">{data.post.title}</h1>
			<p class="mt-5 max-w-3xl text-xl leading-8 text-slate-600">{data.post.description}</p>
			{#if data.post.published_at}
				<time
					class="mt-5 block text-sm text-slate-500"
					datetime={data.post.published_at.toISOString()}
					>{dateFormat.format(data.post.published_at)}</time
				>
			{/if}
		</header>
		<div class="mt-8 lg:mt-10"><ArticleBlocks blocks={data.post.blocks} showContents /></div>
		<aside
			class={hasContents
				? 'mt-12 rounded-2xl p-6 sm:p-8 lg:flex lg:items-center lg:justify-between lg:gap-8'
				: 'mt-12 rounded-2xl p-6 sm:p-8'}
			class:bg-indigo-50={!data.winterHoliday}
			class:winter-signup={data.winterHoliday}
			aria-labelledby="campaign-cta"
		>
			<div class={hasContents ? 'max-w-2xl' : undefined}>
				<h2 id="campaign-cta" class="text-2xl font-bold">
					Give your next QR code an editable link
				</h2>
				<p class="mt-3 leading-7 text-slate-700">
					Create a campaign and update where the code sends visitors after your artwork has gone to
					print.
				</p>
			</div>
			<a
				class={hasContents
					? 'mt-5 inline-block shrink-0 rounded-lg bg-indigo-700 px-5 py-3 font-semibold text-white hover:bg-indigo-800 lg:mt-0'
					: 'mt-5 inline-block rounded-lg bg-indigo-700 px-5 py-3 font-semibold text-white hover:bg-indigo-800'}
				href={data.user ? '/' : '/signup'}
				>{data.user ? 'Open your workspace' : 'Create a free account'}</a
			>
		</aside>
	</article>
</main>

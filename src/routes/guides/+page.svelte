<script lang="ts">
	import Nav from '$lib/elements/nav/nav.svelte';
	import { newsTitle } from '$lib/news';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
</script>

<svelte:head><title>{newsTitle}</title></svelte:head>
<Nav />
<main id="main-content" tabindex="-1" class="min-h-[75vh] bg-slate-50 text-slate-900" class:winter-backdrop={data.winterHoliday}>
	<header class="border-b border-indigo-100 bg-indigo-50">
		<div class="mx-auto max-w-5xl px-5 py-3 sm:py-4">
			<h1 class="text-xl font-bold tracking-tight sm:text-2xl">QR code guides</h1>
			<p class="mt-1 text-base leading-6 text-slate-600">
				Make a QR code for your next project, get it ready to print, and learn when an editable
				campaign makes sense.
			</p>
		</div>
	</header>
	<div class="mx-auto max-w-5xl px-5 py-12">
		{#if data.canEdit}
			<a class="mb-6 inline-block font-semibold text-indigo-700 underline" href="/admin"
				>Manage articles</a
			>
		{/if}
		{#if data.posts.length}
			<div class="grid gap-5 sm:grid-cols-2">
				{#each data.posts as post (post.id)}
					<article
						class="overflow-hidden rounded-2xl border border-slate-200 motion-safe:transition-shadow hover:shadow-[0_0_16px_rgba(79,70,229,0.16)]"
						class:bg-white={!data.winterHoliday}
					>
						<a
							href={post.path}
							aria-labelledby={'guide-' + post.id}
							class="flex h-full flex-col focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-600"
						>
							<img
								src={post.cover}
								alt=""
								loading="lazy"
								decoding="async"
								referrerpolicy="no-referrer"
								class="aspect-video w-full bg-slate-100 object-cover"
							/>
							<div class="grow p-6 sm:p-8" class:winter-guide-card={data.winterHoliday}>
								<h2
									id={'guide-' + post.id}
									class="text-xl font-semibold text-indigo-800"
								>
									{post.title}
								</h2>
								<p class="mt-3 leading-7 text-slate-600">{post.description}</p>
							</div>
						</a>
					</article>
				{/each}
			</div>
		{:else}
			<p class="text-slate-600">Guides will appear here when published.</p>
		{/if}
		<p class="mt-10">
			<a class="font-semibold text-indigo-700 underline" href={data.user ? '/' : '/signup'}>
				{data.user ? 'Open your workspace' : 'Create a free account'}
			</a>
		</p>
	</div>
</main>

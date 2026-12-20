<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
</script>

<svelte:head><title>Articles | Site administration</title></svelte:head>
<main class="min-h-screen bg-slate-50 px-5 py-12 text-slate-900">
	<div class="mx-auto max-w-5xl">
		<a href="/admin" class="font-semibold text-indigo-700 underline">Site administration</a>
		<div class="mb-6 mt-4 flex flex-wrap items-center justify-between gap-4">
			<h1 class="text-4xl font-bold tracking-tight">Articles</h1>
			<a
				href="/admin"
				class="rounded-lg bg-indigo-700 px-4 py-2 font-semibold text-white hover:bg-indigo-800"
				>New page</a
			>
		</div>
		{#if data.articles.length}
			<ul class="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
				{#each data.articles as article (article.id)}
					{@const date = article.published_at ?? article.updated_at}
					<li class="grid gap-3 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
						<div class="min-w-0">
							<a
								href="/admin?edit={encodeURIComponent(article.id)}"
								class="break-words font-semibold text-indigo-700 underline underline-offset-2"
								>{article.title}</a
							>
							<p class="mt-1 break-all text-sm text-slate-600">{article.path}</p>
						</div>
						<div class="text-sm sm:text-right">
							<span
								class="inline-block rounded-full px-2.5 py-1 font-semibold {article.published_at
									? 'bg-emerald-100 text-emerald-800'
									: 'bg-amber-100 text-amber-900'}"
								>{article.published_at ? 'Published' : 'Draft'}</span
							>
							<p class="mt-1 text-slate-600">
								{article.published_at ? 'Published' : 'Last edited'}
								<time datetime={date.toISOString()}>{dateFormat.format(date)}</time>
							</p>
						</div>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="rounded-xl border border-slate-200 bg-white p-5 text-slate-600">No articles yet.</p>
		{/if}
	</div>
</main>

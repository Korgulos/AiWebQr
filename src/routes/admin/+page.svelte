<script lang="ts">
	import { maxSitePagePath } from '$lib/news';
	import ArticleEditor from '$lib/elements/article-editor.svelte';
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
	let uploading = $state(false);
	let checkedPath = $state<{
		path: string;
		id: string | null;
		message: string;
		available: boolean;
	} | null>(null);
	let checkingPath = $state(false);
	let requestNumber = 0;

	function clearPathCheck() {
		requestNumber++;
		checkedPath = null;
		checkingPath = false;
	}

	async function checkPath(event: MouseEvent) {
		const input = (event.currentTarget as HTMLButtonElement).form?.elements.namedItem('path');
		if (!(input instanceof HTMLInputElement)) return;
		const path = input.value;
		const id = data.page?.id ?? null;
		const query = new URLSearchParams({ path });
		if (id) query.set('editing', id);
		const current = ++requestNumber;
		checkingPath = true;
		try {
			const response = await fetch('/api/admin/page-path?' + query);
			const result = await response.json();
			if (current !== requestNumber) return;
			checkedPath = {
				path,
				id,
				available: response.ok,
				message: response.ok ? `${result.path} is available.` : result.error
			};
		} catch {
			if (current === requestNumber)
				checkedPath = {
					path,
					id,
					available: false,
					message: 'Could not check the path. Try again.'
				};
		} finally {
			if (current === requestNumber) checkingPath = false;
		}
	}
	const fieldClass =
		'mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900';
</script>

<svelte:head><title>Site administration | QR Gen Me</title></svelte:head>
<main class="min-h-screen bg-slate-50 px-5 py-12 text-slate-900">
	<div class="mx-auto max-w-6xl">
		<a href="/guides" class="font-semibold text-indigo-700 underline">View guides</a>
		<h1 class="mt-4 text-4xl font-bold tracking-tight">Site administration</h1>
		<div class="mt-8 grid items-start gap-8 md:grid-cols-[16rem_minmax(0,1fr)]">
			<nav class="rounded-xl border border-slate-200 bg-white p-5" aria-label="Site pages">
				<a
					class="font-semibold text-indigo-700 underline"
					aria-current={!data.page ? 'page' : undefined}
					href="/admin">New page</a
				>
				<ul class="mt-4 space-y-4">
					{#each data.pages as post (post.id)}
						<li>
							<a
								class="block break-words font-medium text-slate-800 hover:text-indigo-700"
								aria-current={data.page?.id === post.id ? 'page' : undefined}
								href="/admin?edit={post.id}">{post.title}</a
							>
							<span class="block text-sm text-slate-600"
								>{post.published_at ? 'Published' : 'Draft'}</span
							>
							<span class="block break-all text-sm text-slate-600">{post.path}</span>
						</li>
					{/each}
				</ul>
			</nav>
			<section class="min-w-0 rounded-xl border border-slate-200 bg-white p-5 sm:p-8">
				<h2 class="text-2xl font-bold">{data.page ? 'Edit page' : 'New page'}</h2>
				{#if data.page?.published_at}
					<a class="mt-2 inline-block text-indigo-700 underline" href={data.page.path}
						>View published page</a
					>
				{/if}
				{#if form?.message}
					<p role="alert" class="mt-4 rounded-lg bg-red-50 p-3 text-red-800">{form.message}</p>
				{/if}
				{#key data.page?.id}
					<form method="POST" class="mt-6 space-y-5">
						<div>
							<label class="block font-medium" for="site-page-path">Page path</label>
							<div class="flex flex-wrap items-start gap-2 sm:flex-nowrap">
								<input
									id="site-page-path"
									class={fieldClass}
									name="path"
									required
									maxlength={maxSitePagePath + 1}
									value={form?.values?.path ?? data.page?.path ?? ''}
									placeholder="/guides/qr/flyers"
									aria-describedby="page-path-help"
									oninput={clearPathCheck}
								/>
								<button
									type="button"
									class="mt-2 shrink-0 rounded-lg border border-indigo-200 px-3 py-2 font-semibold text-indigo-800 hover:bg-indigo-50"
									onclick={checkPath}
									disabled={checkingPath}
									>{checkingPath ? 'Checking…' : 'Check availability'}</button
								>
							</div>
							<p id="page-path-help" class="mt-1 text-sm text-slate-600">
								Enter the address after your domain. Use lowercase letters, numbers, hyphens or
								underscores, with slashes between sections.
								{#if data.page?.published_at}Changing this path changes the published URL.{/if}
							</p>
							{#if checkedPath && checkedPath.id === (data.page?.id ?? null)}
								<p
									aria-live="polite"
									class={checkedPath.available
										? 'mt-2 text-sm text-emerald-800'
										: 'mt-2 text-sm text-red-800'}
								>
									{checkedPath.message}
								</p>
							{/if}
						</div>
						<label class="block font-medium"
							>Article title (H1)
							<input
								class={fieldClass}
								name="title"
								required
								maxlength="120"
								value={form?.values?.title ?? data.page?.title ?? ''}
							/>
						</label>
						<label class="block font-medium"
							>Summary and search description
							<textarea
								class={fieldClass}
								name="description"
								required
								maxlength="160"
								rows="2"
								value={form?.values?.description ?? data.page?.description ?? ''}
							></textarea>
						</label>
						<ArticleEditor
							initialBlocks={form?.values?.blocks ?? data.page?.blocks ?? []}
							initialCover={form?.values ? form.values.cover : data.page?.cover ?? null}
							bind:uploading
						/>
						<div class="flex flex-wrap gap-3">
							<button
								class="rounded-lg border border-slate-300 px-4 py-2 font-semibold hover:bg-slate-50"
								name="intent"
								disabled={uploading}
								value="save"
								>{data.page?.published_at ? 'Save published changes' : 'Save draft'}</button
							>
							{#if data.page?.published_at}
								<button
									class="rounded-lg px-4 py-2 font-semibold text-red-700 hover:bg-red-50"
									name="intent"
									disabled={uploading}
									value="unpublish"
									formnovalidate>Unpublish</button
								>
							{:else}
								<button
									class="rounded-lg bg-indigo-700 px-4 py-2 font-semibold text-white hover:bg-indigo-800"
									name="intent"
									disabled={uploading}
									value="publish">Publish page</button
								>
							{/if}
						</div>
					</form>
					{#if data.page}
						<details class="mt-8 border-t border-slate-200 pt-4">
							<summary class="w-fit cursor-pointer font-semibold text-red-700">Delete page</summary>
							<form method="POST" class="mt-3 space-y-3">
								<p class="text-sm text-slate-700">
									Permanently delete {data.page.title} and free the address {data.page.path}.
								</p>
								<button
									name="intent"
									value="delete"
									disabled={uploading}
									class="rounded-lg bg-red-700 px-4 py-2 font-semibold text-white hover:bg-red-800 disabled:opacity-50"
									>Confirm delete</button
								>
							</form>
						</details>
					{/if}
				{/key}
			</section>
		</div>
	</div>
</main>

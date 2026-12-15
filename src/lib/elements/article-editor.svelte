<script lang="ts">
	import { tick, untrack } from 'svelte';
	import {
		articleBlockLabels,
		articleLinkUrl,
		imageUrl,
		maxArticleBlocks,
		maxArticleListItemLength,
		maxArticleListItems,
		maxArticleTableCellLength,
		maxArticleTableColumns,
		maxArticleTableRows,
		type ArticleBlock,
		type ArticleCover
	} from '$lib/news';
	import ArticleBlocks from './article-blocks.svelte';

	let {
		initialBlocks,
		initialCover,
		uploading = $bindable(false)
	}: {
		initialBlocks: ArticleBlock[];
		initialCover: ArticleCover | null;
		uploading?: boolean;
	} = $props();
	let nextId = 0;
	let items = $state(
		untrack(() => initialBlocks.map((block) => ({ id: nextId++, block: copyBlock(block) })))
	);
	let coverChoice = $state(
		untrack(() => {
			if (initialCover?.source === 'custom') return 'custom';
			const selected = items.find(
				({ block }) => block.type === 'image' && block.url === initialCover?.url
			);
			return selected ? String(selected.id) : 'first';
		})
	);
	let customCoverUrl = $state(
		untrack(() => (initialCover?.source === 'custom' ? initialCover.url : ''))
	);
	let uploadId = $state<number | 'cover' | null>(null);
	let uploadError = $state('');
	let preview = $state(false);
	let announcement = $state('');
	let link = $state<{
		id: number;
		start: number;
		end: number;
		label: string;
		address: string;
		error: string;
	} | null>(null);

	const fieldClass =
		'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900';
	const addButtonClass =
		'rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50';
	const removeButtonClass =
		'rounded px-2 py-1 text-sm text-red-700 hover:bg-red-100 disabled:text-slate-400';
	const blockLabels = {
		...articleBlockLabels,
		heading: 'Section heading (H2)',
		subheading: 'Subheading (H3)',
		paragraph: 'Paragraph (P)'
	};
	const types = Object.keys(blockLabels) as ArticleBlock['type'][];
	const blocks = $derived(items.map(({ block }) => block));
	const firstImage = $derived(
		items.find(({ block }) => block.type === 'image' && imageUrl(block.url))?.block
	);
	const selectedImage = $derived(items.find(({ id }) => String(id) === coverChoice)?.block);
	const coverAddress = $derived(
		coverChoice === 'custom'
			? customCoverUrl
			: selectedImage?.type === 'image'
				? selectedImage.url
				: ''
	);
	const coverPreview = $derived(
		coverChoice === 'first'
			? (firstImage?.type === 'image' && imageUrl(firstImage.url)) || '/og/home.png'
			: imageUrl(coverAddress)
	);

	function copyBlock(block: ArticleBlock): ArticleBlock {
		if (block.type === 'list') return { ...block, items: [...block.items] };
		if (block.type === 'table') {
			return { ...block, headers: [...block.headers], rows: block.rows.map((row) => [...row]) };
		}
		return { ...block };
	}

	function emptyBlock(type: ArticleBlock['type']): ArticleBlock {
		switch (type) {
			case 'image':
				return { type, url: '', alt: '', caption: '' };
			case 'list':
				return { type, ordered: false, items: [''] };
			case 'table':
				return { type, headers: [''], rows: [['']] };
			default:
				return { type, text: '' };
		}
	}

	function add(type: ArticleBlock['type']) {
		if (items.length >= maxArticleBlocks) return;
		items.push({ id: nextId++, block: emptyBlock(type) });
		announcement = `${articleBlockLabels[type]} added.`;
	}

	function move(index: number, direction: -1 | 1) {
		const target = index + direction;
		if (target < 0 || target >= items.length) return;
		const [item] = items.splice(index, 1);
		items.splice(target, 0, item);
		announcement = `${articleBlockLabels[item.block.type]} moved to position ${target + 1}.`;
	}

	function remove(index: number) {
		const [item] = items.splice(index, 1);
		if (link?.id === item.id) link = null;
		if (coverChoice === String(item.id)) coverChoice = 'first';
		announcement = `${articleBlockLabels[item.block.type]} removed.`;
	}

	async function openLink(id: number) {
		const paragraph = document.getElementById(`paragraph-${id}`);
		if (!(paragraph instanceof HTMLTextAreaElement)) return;
		let { selectionStart: start, selectionEnd: end } = paragraph;
		const selected = paragraph.value.slice(start, end);
		const label = selected.trim();
		if (label) {
			start += selected.length - selected.trimStart().length;
			end -= selected.length - selected.trimEnd().length;
		}
		link = { id, start, end, label, address: '', error: '' };
		await tick();
		document.getElementById(`link-${label ? 'address' : 'label'}-${id}`)?.focus();
	}

	async function closeLink(cursor?: number) {
		if (!link) return;
		const id = link.id;
		link = null;
		await tick();
		const paragraph = document.getElementById(`paragraph-${id}`);
		if (!(paragraph instanceof HTMLTextAreaElement)) return;
		paragraph.focus();
		if (cursor !== undefined) paragraph.setSelectionRange(cursor, cursor);
	}

	function insertLink() {
		if (!link) return;
		const item = items.find(({ id }) => id === link?.id);
		if (item?.block.type !== 'paragraph') return;
		const label = link.label.trim();
		const href = articleLinkUrl(link.address);
		if (!label || /[\[\]\r\n]/.test(label)) {
			link.error = 'Enter link text on one line without square brackets.';
			return;
		}
		if (!href) {
			link.error = 'Enter an address starting with /, #, https://, or http://.';
			return;
		}
		const address = href.replaceAll('(', '%28').replaceAll(')', '%29');
		const markup = `[${label}](${address})`;
		const text = item.block.text.slice(0, link.start) + markup + item.block.text.slice(link.end);
		if (text.length > 30_000) {
			link.error = 'This link would make the paragraph longer than 30,000 characters.';
			return;
		}
		item.block.text = text;
		announcement = 'Link inserted.';
		void closeLink(link.start + markup.length);
	}

	function handleLinkKey(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (event.key === 'Enter') {
			event.preventDefault();
			insertLink();
		}
		if (event.key === 'Escape') {
			event.preventDefault();
			void closeLink();
		}
	}

	async function upload(event: Event, id: number | 'cover') {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file || uploading) return;
		uploading = true;
		uploadId = id;
		uploadError = '';
		try {
			const response = await fetch('/api/admin/images', { method: 'POST', body: file });
			const result = await response.json().catch(() => null);
			if (!response.ok || typeof result?.url !== 'string' || !imageUrl(result.url)) {
				uploadError = result?.error || 'Could not upload the image. Please try again.';
				return;
			}
			if (id === 'cover') {
				customCoverUrl = result.url;
			} else {
				const item = items.find((item) => item.id === id);
				if (item?.block.type === 'image') item.block.url = result.url;
			}
			announcement = 'Image uploaded.';
		} catch {
			uploadError = 'Could not upload the image. Please try again.';
		} finally {
			uploading = false;
		}
	}
</script>

<section aria-labelledby="cover-heading" class="space-y-3 rounded-xl border border-slate-200 p-4">
	<h3 id="cover-heading" class="text-xl font-bold">Cover image</h3>
	<p class="text-sm text-slate-600" id="cover-help">
		This image appears on the article card in Guides.
	</p>
	<label class="block text-sm font-medium">
		Image source
		<select
			class={fieldClass}
			bind:value={coverChoice}
			aria-describedby="cover-help"
			disabled={uploading && uploadId === 'cover'}
		>
			<option value="first">First article image (default)</option>
			{#each items as { id, block }, index (id)}
				{#if block.type === 'image' && (imageUrl(block.url) || coverChoice === String(id))}
					<option value={String(id)}>
						{block.alt.trim() ? `Image block ${index + 1} · ${block.alt.trim()}` : `Image block ${index + 1}`}
					</option>
				{/if}
			{/each}
			<option value="custom">Separate cover image</option>
		</select>
	</label>
	<input
		type="hidden"
		name="coverSource"
		value={coverChoice === 'first' || coverChoice === 'custom' ? coverChoice : 'article'}
	/>
	<input type="hidden" name="coverUrl" value={coverAddress} />
	{#if coverChoice === 'custom'}
		<label class="block text-sm font-medium">
			Upload cover image
			<input
				type="file"
				accept="image/png,image/jpeg,image/webp"
				disabled={uploading}
				onchange={(event) => upload(event, 'cover')}
				class="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-indigo-100 file:px-3 file:font-semibold file:text-indigo-900"
			/>
		</label>
		{#if uploadId === 'cover'}
			{#if uploading}<p role="status" class="text-sm text-slate-600">Uploading image…</p>{/if}
			{#if uploadError}<p role="alert" class="text-sm text-red-800">{uploadError}</p>{/if}
		{/if}
		<label class="block text-sm font-medium">
			Cover image URL
			<input
				class={fieldClass}
				type="url"
				bind:value={customCoverUrl}
				maxlength="2048"
				placeholder="https://"
			/>
		</label>
	{/if}
	{#if coverPreview}
		<img
			src={coverPreview}
			alt="Guides cover preview"
			width="256"
			height="144"
			class="aspect-video w-full max-w-64 rounded-lg bg-slate-100 object-cover"
			referrerpolicy="no-referrer"
		/>
	{/if}
</section>

<section aria-labelledby="content-heading" class="space-y-4">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h3 id="content-heading" class="text-xl font-bold">Page content</h3>
		<button
			type="button"
			class="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50"
			aria-expanded={preview}
			onclick={() => (preview = !preview)}>{preview ? 'Hide preview' : 'Show preview'}</button
		>
	</div>
	<input type="hidden" name="blocks" value={JSON.stringify(blocks)} />
	<p class="sr-only" role="status">{announcement}</p>
	{#if !items.length}<p class="text-slate-600">
			Add a content block to start building your page.
		</p>{/if}
	{#each items as item, index (item.id)}
		{@const block = item.block}
		<div
			class="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-4"
			role="group"
			aria-label={blockLabels[block.type] + ' ' + (index + 1)}
		>
			<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
				<span class="font-semibold text-slate-900">{blockLabels[block.type]}</span>
				<div class="flex flex-wrap gap-2 text-sm">
					<button
						type="button"
						onclick={() => move(index, -1)}
						disabled={index === 0}
						class="rounded px-2 py-1 text-indigo-700 hover:bg-indigo-100 disabled:text-slate-400"
						>Move up</button
					>
					<button
						type="button"
						onclick={() => move(index, 1)}
						disabled={index === items.length - 1}
						class="rounded px-2 py-1 text-indigo-700 hover:bg-indigo-100 disabled:text-slate-400"
						>Move down</button
					>
					<button
						type="button"
						onclick={() => remove(index)}
						disabled={uploading && uploadId === item.id}
						class="rounded px-2 py-1 text-red-700 hover:bg-red-100">Remove</button
					>
				</div>
			</div>
			{#if block.type === 'image'}
				{@const src = imageUrl(block.url)}
				{#if src}<img
						{src}
						alt={block.alt}
						class="mb-3 max-h-48 max-w-full rounded-lg object-contain"
						referrerpolicy="no-referrer"
					/>{/if}
				<div class="grid gap-3">
					<label class="text-sm font-medium"
						>Upload image
						<input
							type="file"
							accept="image/png,image/jpeg,image/webp"
							disabled={uploading}
							onchange={(event) => upload(event, item.id)}
							class="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-indigo-100 file:px-3 file:py-2 file:font-semibold file:text-indigo-900"
						/>
					</label>
					{#if uploadId === item.id}
						{#if uploading}<p role="status" class="text-sm text-slate-600">Uploading image…</p>{/if}
						{#if uploadError}<p role="alert" class="text-sm text-red-800">{uploadError}</p>{/if}
					{/if}
					<label class="text-sm font-medium"
						>Image URL
						<input
							class={fieldClass}
							type="url"
							bind:value={block.url}
							maxlength="2048"
							placeholder="https://"
						/>
					</label>
					<label class="text-sm font-medium"
						>Alternate text
						<input
							class={fieldClass}
							bind:value={block.alt}
							maxlength="250"
							placeholder="Describe the image for readers who cannot see it"
						/>
					</label>
					<label class="text-sm font-medium"
						>Caption (optional)
						<input class={fieldClass} bind:value={block.caption} maxlength="500" />
					</label>
				</div>
			{:else if block.type === 'list'}
				<div class="space-y-3">
					<label class="block w-fit text-sm font-medium">
						List style
						<select class={fieldClass} bind:value={block.ordered}>
							<option value={false}>Bulleted</option>
							<option value={true}>Numbered</option>
						</select>
					</label>
					{#each block.items.keys() as itemIndex}
						<div class="flex flex-wrap items-end gap-2 sm:flex-nowrap">
							<label class="min-w-0 grow text-sm font-medium">
								Item {itemIndex + 1}
								<input
									class={fieldClass}
									bind:value={block.items[itemIndex]}
									maxlength={maxArticleListItemLength}
								/>
							</label>
							<button
								type="button"
								class={removeButtonClass}
								aria-label="Remove item {itemIndex + 1}"
								disabled={block.items.length <= 1}
								onclick={() => block.items.splice(itemIndex, 1)}>Remove item</button
							>
						</div>
					{/each}
					<button
						type="button"
						class={addButtonClass}
						disabled={block.items.length >= maxArticleListItems}
						onclick={() => block.items.push('')}>Add item</button
					>
				</div>
			{:else if block.type === 'table'}
				<div class="space-y-3">
					<div class="overflow-x-auto">
						<table class="w-full border-separate border-spacing-2 text-left text-sm">
							<caption class="sr-only">Edit table headers and cells</caption>
							<thead>
								<tr>
									{#each block.headers.keys() as columnIndex}
										<th scope="col" class="min-w-40 align-top">
											<label class="block font-medium">
												Header {columnIndex + 1}
												<input
													class={fieldClass}
													bind:value={block.headers[columnIndex]}
													maxlength={maxArticleTableCellLength}
												/>
											</label>
											<button
												type="button"
												class={removeButtonClass}
												aria-label="Remove column {columnIndex + 1}"
												disabled={block.headers.length <= 1}
												onclick={() => {
													block.headers.splice(columnIndex, 1);
													for (const row of block.rows) row.splice(columnIndex, 1);
												}}>Remove column</button
											>
										</th>
									{/each}
									<th scope="col" class="sr-only">Row actions</th>
								</tr>
							</thead>
							<tbody>
								{#each block.rows as row, rowIndex}
									<tr>
										{#each row.keys() as columnIndex}
											<td>
												<input
													class={fieldClass}
													aria-label="Row {rowIndex + 1}, column {columnIndex + 1}"
													bind:value={row[columnIndex]}
													maxlength={maxArticleTableCellLength}
												/>
											</td>
										{/each}
										<td class="whitespace-nowrap">
											<button
												type="button"
												class={removeButtonClass}
												aria-label="Remove row {rowIndex + 1}"
												disabled={block.rows.length <= 1}
												onclick={() => block.rows.splice(rowIndex, 1)}>Remove row</button
											>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
					<div class="flex flex-wrap gap-2">
						<button
							type="button"
							class={addButtonClass}
							disabled={block.rows.length >= maxArticleTableRows}
							onclick={() => block.rows.push(block.headers.map(() => ''))}>Add row</button
						>
						<button
							type="button"
							class={addButtonClass}
							disabled={block.headers.length >= maxArticleTableColumns}
							onclick={() => {
								block.headers.push('');
								for (const row of block.rows) row.push('');
							}}>Add column</button
						>
					</div>
				</div>
			{:else if block.type === 'paragraph'}
				<button
					type="button"
					class="mb-1 rounded border border-indigo-200 bg-white px-3 py-1.5 text-sm font-semibold text-indigo-800 hover:bg-indigo-50"
					aria-expanded={link?.id === item.id}
					onclick={() => openLink(item.id)}>Insert link</button
				>
				{#if link?.id === item.id}
					<div class="my-2 space-y-2 rounded-lg border border-indigo-200 bg-indigo-50 p-3">
						<label class="block text-sm font-medium" for="link-label-{item.id}">Link text</label>
						<input
							id="link-label-{item.id}"
							class={fieldClass}
							bind:value={link.label}
							onkeydown={handleLinkKey}
						/>
						<label class="block text-sm font-medium" for="link-address-{item.id}">Link address</label>
						<input
							id="link-address-{item.id}"
							class={fieldClass}
							bind:value={link.address}
							maxlength="2048"
							placeholder="/arte-qr-gen or https://example.com"
							onkeydown={handleLinkKey}
						/>
						{#if link.error}<p role="alert" class="text-sm text-red-800">{link.error}</p>{/if}
						<div class="flex flex-wrap gap-2">
							<button
								type="button"
								class="rounded bg-indigo-700 px-3 py-1.5 text-sm font-semibold text-white"
								onclick={insertLink}>Add link</button
							>
							<button type="button" class="px-3 text-sm" onclick={() => closeLink()}>Cancel</button>
						</div>
					</div>
				{/if}
				<textarea
					id="paragraph-{item.id}"
					class={fieldClass}
					aria-label="Paragraph (P) text"
					bind:value={block.text}
					oninput={() => {
						if (link?.id === item.id) link = null;
					}}
					rows="4"
					maxlength="30000"
				></textarea>
			{:else}
				<input
					class={fieldClass}
					aria-label={blockLabels[block.type] + ' text'}
					bind:value={block.text}
					maxlength="300"
				/>
			{/if}
		</div>
	{/each}
	<div class="flex flex-wrap gap-2" aria-label="Add content block">
		{#each types as type}
			<button
				type="button"
				onclick={() => add(type)}
				disabled={items.length >= maxArticleBlocks}
				class={addButtonClass}
				>Add {blockLabels[type][0].toLowerCase() + blockLabels[type].slice(1)}</button
			>
		{/each}
	</div>
	{#if preview}
		<section aria-label="Content preview" class="rounded-xl border border-indigo-200 bg-white p-5">
			<p class="mb-3 text-sm font-semibold text-indigo-800">Content preview</p>
			<ArticleBlocks {blocks} showContents />
		</section>
	{/if}
</section>

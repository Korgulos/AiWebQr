<script lang="ts">
	import { articleParagraphParts, imageUrl, type ArticleBlock } from '$lib/news';

	type HeadingEntry = {
		kind: 'heading';
		level: 2 | 3;
		id: string;
		number: string;
		text: string;
	};

	type ListEntry = {
		kind: 'list';
		ordered: boolean;
		items: string[];
	};

	type TableEntry = {
		kind: 'table';
		headers: string[];
		rows: string[][];
	};

	type BlockEntry =
		| HeadingEntry
		| { kind: 'paragraph'; text: string }
		| { kind: 'image'; src: string; alt: string; caption: string }
		| ListEntry
		| TableEntry;

	type TocChild = {
		id: string;
		number: string;
		text: string;
	};

	type TocSection = {
		id: string;
		number: string;
		text: string;
		children: TocChild[];
	};

	let {
		blocks,
		showContents = false
	}: {
		blocks: ArticleBlock[];
		showContents?: boolean;
	} = $props();

	function slugify(text: string): string {
		return text
			.toLowerCase()
			.normalize('NFC')
			.replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
			.replace(/^-+|-+$/g, '');
	}

	function uniqueFragment(text: string, usedIds: Set<string>): string {
		const base = `article-section-${slugify(text) || 'untitled'}`;
		if (!usedIds.has(base)) {
			usedIds.add(base);
			return base;
		}
		let suffix = 2;
		while (usedIds.has(`${base}-${suffix}`)) {
			suffix += 1;
		}
		const candidate = `${base}-${suffix}`;
		usedIds.add(candidate);
		return candidate;
	}

	function formatHeadingNumber(number: string): string {
		return number.includes('.') ? number : `${number}.`;
	}

	const outline = $derived.by(() => {
		const usedIds = new Set<string>();
		const entries: BlockEntry[] = [];
		const toc: TocSection[] = [];
		let topCounter = 0;
		let subCounter = 0;
		let currentSection: TocSection | null = null;

		for (const block of blocks) {
			if (block.type === 'heading') {
				const text = block.text.trim();
				if (!text) continue;
				topCounter += 1;
				subCounter = 0;
				const number = formatHeadingNumber(String(topCounter));
				const id = uniqueFragment(text, usedIds);
				currentSection = { id, number, text, children: [] };
				toc.push(currentSection);
				entries.push({ kind: 'heading', level: 2, id, number, text });
			} else if (block.type === 'subheading') {
				const text = block.text.trim();
				if (!text) continue;
				const id = uniqueFragment(text, usedIds);
				if (currentSection) {
					subCounter += 1;
					const number = formatHeadingNumber(`${topCounter}.${subCounter}`);
					currentSection.children.push({ id, number, text });
					entries.push({ kind: 'heading', level: 3, id, number, text });
				} else {
					// Preserve legacy H3s appearing before any H2 as top-level contents entries.
					topCounter += 1;
					const number = formatHeadingNumber(String(topCounter));
					toc.push({ id, number, text, children: [] });
					entries.push({ kind: 'heading', level: 3, id, number, text });
				}
			} else if (block.type === 'paragraph') {
				if (!block.text) continue;
				entries.push({ kind: 'paragraph', text: block.text });
			} else if (block.type === 'image') {
				const src = imageUrl(block.url);
				if (!src) continue;
				entries.push({
					kind: 'image',
					src,
					alt: block.alt,
					caption: block.caption
				});
			} else if (block.type === 'list') {
				const items = block.items.map((item) => item.trim()).filter(Boolean);
				if (!items.length) continue;
				entries.push({
					kind: 'list',
					ordered: Boolean(block.ordered),
					items
				});
			} else if (block.type === 'table') {
				const headers = block.headers.map((header) => header.trim());
				if (!headers.length) continue;
				const rows = block.rows.map((row) =>
					headers.map((_, colIndex) => (row[colIndex] ?? '').trim())
				);
				const hasContent =
					headers.some(Boolean) || rows.some((row) => row.some((cell) => cell.length > 0));
				if (!hasContent) continue;
				entries.push({ kind: 'table', headers, rows });
			}
		}

		return { entries, toc };
	});
</script>

{#snippet inlineText(text: string)}
	{#each articleParagraphParts(text) as part}{#if part.href}<a
				href={part.href}
				class="font-medium text-indigo-700 underline underline-offset-4">{part.text}</a
			>{:else}{part.text}{/if}{/each}
{/snippet}

{#snippet renderedBlocks()}
	<div class="flow-root min-w-0 break-words text-lg leading-8 text-slate-700">
		{#each outline.entries as entry, index (index)}
			{#if entry.kind === 'heading'}
				{#if entry.level === 2}
					<h2
						id={entry.id}
						class="mb-4 mt-10 scroll-mt-8 text-2xl font-bold tracking-tight text-slate-900 first:mt-0"
					>
						<span class="mr-1 tabular-nums text-indigo-700">{entry.number}</span>{' '}<span
							>{entry.text}</span
						>
					</h2>
				{:else}
					<h3
						id={entry.id}
						class="mb-3 mt-7 scroll-mt-8 text-xl font-semibold tracking-tight text-slate-900 first:mt-0"
					>
						<span class="mr-1 tabular-nums text-indigo-700">{entry.number}</span>{' '}<span
							>{entry.text}</span
						>
					</h3>
				{/if}
			{:else if entry.kind === 'paragraph'}
				<p class="mb-5 whitespace-pre-line">{@render inlineText(entry.text)}</p>
			{:else if entry.kind === 'image'}
				<figure class="my-7">
					<img
						src={entry.src}
						alt={entry.alt}
						class="mx-auto block h-auto max-w-full rounded-xl"
						loading="lazy"
						decoding="async"
						referrerpolicy="no-referrer"
					/>
					{#if entry.caption}<figcaption class="mt-3 text-center text-sm leading-6 text-slate-600">
							{entry.caption}
						</figcaption>{/if}
				</figure>
			{:else if entry.kind === 'list'}
				{#if entry.ordered}
					<ol
						class="mb-5 list-decimal space-y-2 pl-6 marker:font-semibold marker:text-indigo-700 dark:marker:text-indigo-300"
					>
						{#each entry.items as item}
							<li class="pl-1">{@render inlineText(item)}</li>
						{/each}
					</ol>
				{:else}
					<ul
						class="mb-5 list-disc space-y-2 pl-6 marker:text-indigo-600 dark:marker:text-indigo-300"
					>
						{#each entry.items as item}
							<li class="pl-1">{@render inlineText(item)}</li>
						{/each}
					</ul>
				{/if}
			{:else if entry.kind === 'table'}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex (The overflow region needs focus for keyboard scrolling.) -->
				<div
					class="my-7 w-full max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
					role="region"
					aria-label="Article table"
					tabindex="0"
				>
					<table class="w-full min-w-full border-collapse text-left text-sm leading-6 sm:text-base">
						<thead>
							<tr class="border-b border-slate-200 bg-slate-50">
								{#each entry.headers as header}
									<th
										scope="col"
										class="min-w-[7rem] whitespace-nowrap px-4 py-3 font-semibold text-slate-900"
									>
										{@render inlineText(header)}
									</th>
								{/each}
							</tr>
						</thead>
						{#if entry.rows.length > 0}
							<tbody>
								{#each entry.rows as row}
									<tr class="border-b border-slate-200 last:border-b-0">
										{#each row as cell}
											<td class="min-w-[7rem] px-4 py-3 align-top text-slate-700">
												{@render inlineText(cell)}
											</td>
										{/each}
									</tr>
								{/each}
							</tbody>
						{/if}
					</table>
				</div>
			{/if}
		{/each}
	</div>
{/snippet}

{#if showContents && outline.toc.length > 0}
	<div class="lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)] lg:items-start lg:gap-12">
		<aside class="mb-8 lg:sticky lg:top-8 lg:mb-0">
			<nav
				aria-labelledby="article-contents-heading"
				class="rounded-2xl border border-slate-200 bg-slate-50 p-5 lg:max-h-[calc(100vh-4rem)] lg:overflow-y-auto"
			>
				<p
					id="article-contents-heading"
					class="text-xs font-semibold uppercase tracking-wider text-slate-500"
				>
					Contents
				</p>
				<ol class="mt-3 list-none space-y-1.5 pl-0 text-sm leading-6">
					{#each outline.toc as section (section.id)}
						<li>
							<a
								href={'#' + section.id}
								class="flex items-baseline gap-2 rounded-lg px-2 py-1.5 font-medium text-slate-800 transition-colors hover:bg-indigo-50 hover:text-indigo-600"
							>
								<span class="shrink-0 font-semibold tabular-nums text-indigo-700"
									>{section.number}</span
								>{' '}<span class="min-w-0 [overflow-wrap:anywhere]">{section.text}</span>
							</a>
							{#if section.children.length > 0}
								<ol class="ml-3 mt-1 list-none space-y-1 border-l border-slate-200 pl-3">
									{#each section.children as child (child.id)}
										<li>
											<a
												href={'#' + child.id}
												class="flex items-baseline gap-2 rounded-lg px-2 py-1 text-slate-600 transition-colors hover:bg-indigo-50 hover:text-indigo-600"
											>
												<span class="shrink-0 text-xs font-semibold tabular-nums text-indigo-600"
													>{child.number}</span
											>{' '}<span class="min-w-0 [overflow-wrap:anywhere]">{child.text}</span>
											</a>
										</li>
									{/each}
								</ol>
							{/if}
						</li>
					{/each}
				</ol>
			</nav>
		</aside>
		<div class="min-w-0 max-w-3xl">
			{@render renderedBlocks()}
		</div>
	</div>
{:else}
	{@render renderedBlocks()}
{/if}

<script lang="ts">
	import { articleParagraphParts, imageUrl, type ArticleBlock } from '$lib/news';
	let { blocks }: { blocks: ArticleBlock[] } = $props();
</script>

<div class="flow-root break-words text-lg leading-8 text-slate-700">
	{#each blocks as block}
		{#if block.type === 'heading' && block.text}
			<h2 class="mb-4 mt-8 text-2xl font-bold tracking-tight text-slate-900">{block.text}</h2>
		{:else if block.type === 'subheading' && block.text}
			<h3 class="mb-3 mt-6 text-xl font-semibold text-slate-900">{block.text}</h3>
		{:else if block.type === 'paragraph' && block.text}
			<p class="mb-5 whitespace-pre-line">{#each articleParagraphParts(block.text) as part}{#if part.href}<a
						href={part.href}
						class="font-medium text-indigo-700 underline underline-offset-4">{part.text}</a
					>{:else}{part.text}{/if}{/each}</p>
		{:else if block.type === 'image'}
			{@const src = imageUrl(block.url)}
			{#if src}
				<figure class="my-7">
					<img
						{src}
						alt={block.alt}
						class="mx-auto block h-auto max-w-full rounded-xl"
						loading="lazy"
						decoding="async"
						referrerpolicy="no-referrer"
					/>
					{#if block.caption}<figcaption class="mt-3 text-center text-sm leading-6 text-slate-600">
							{block.caption}
						</figcaption>{/if}
				</figure>
			{/if}
		{/if}
	{/each}
</div>

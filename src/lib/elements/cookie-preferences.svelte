<script lang="ts">
	import { onMount } from 'svelte';

	let {
		inline,
		preference,
		save,
		close
	}: {
		inline: boolean;
		preference: 'allow' | 'deny' | undefined;
		save: (preference: 'allow' | 'deny') => void;
		close: () => void;
	} = $props();
	let analytics = $derived(preference === 'allow');
	let heading: HTMLHeadingElement;
	onMount(() => {
		if (!inline) heading.focus();
	});
</script>

<section
	id="cookie-preferences"
	aria-labelledby="cookie-preferences-heading"
	class={inline
		? 'mx-auto max-w-3xl px-5 pb-12'
		: 'fixed inset-x-3 bottom-3 z-50 mx-auto max-h-[calc(100dvh-1.5rem)] max-w-xl overflow-auto rounded-xl border border-slate-200 bg-white p-4 shadow-lg sm:p-5'}
>
	<h2
		bind:this={heading}
		tabindex="-1"
		id="cookie-preferences-heading"
		class="font-semibold text-slate-950"
	>
		Cookie preferences
	</h2>
	{#if !inline}
		<p class="mt-1 text-sm text-slate-700">
			Analytics is off. You can close these settings or change your choice in the
			<a class="underline" href="/cookies#cookie-preferences">Cookie Policy</a>.
		</p>
	{/if}
	<form
		class="mt-3"
		onsubmit={(event) => {
			event.preventDefault();
			save(analytics ? 'allow' : 'deny');
		}}
	>
		<div class="flex items-center justify-between gap-4 border-y border-slate-200 py-2">
			<div>
				<p class="text-sm font-medium text-slate-900">Essential cookies</p>
				<p class="text-xs text-slate-600">Sign-in, security and basic site features.</p>
			</div>
			<span class="flex shrink-0 items-center gap-2 text-xs font-medium text-slate-700">
				Always on
				<span
					aria-hidden="true"
					class="relative h-6 w-11 rounded-full bg-slate-600 after:absolute after:left-[22px] after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white"
				></span>
			</span>
		</div>
		<label
			class="flex cursor-pointer items-center justify-between gap-4 border-b border-slate-200 py-2"
		>
			<span>
				<span id="analytics-cookie-label" class="block text-sm font-medium text-slate-900"
					>Analytics cookies</span
				>
				<span id="analytics-cookie-description" class="block text-xs text-slate-600"
					>Google Analytics measures how people use the site.</span
				>
			</span>
			<span class="relative shrink-0">
				<input
					type="checkbox"
					role="switch"
					aria-labelledby="analytics-cookie-label"
					aria-describedby="analytics-cookie-description"
					class="peer sr-only"
					bind:checked={analytics}
				/>
				<span
					aria-hidden="true"
					class="block h-6 w-11 rounded-full bg-slate-500 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-indigo-600 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-600 peer-focus-visible:ring-offset-2"
				></span>
			</span>
		</label>
		<div class="mt-3 flex flex-wrap gap-2">
			<button
				type="submit"
				class="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
				>Save choices</button
			>
			{#if !inline}
				<button
					type="button"
					class="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
					onclick={close}>Close</button
				>
			{/if}
		</div>
		{#if inline && preference}
			<p role="status" class="mt-2 text-sm text-slate-600">
				Saved setting. Analytics is {preference === 'allow' ? 'on' : 'off'}.
			</p>
		{/if}
	</form>
</section>

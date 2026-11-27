<script lang="ts">
	import { onMount } from 'svelte';
	import type { QRStyle, QRStylePreset } from '$lib/qr-style-preset';

	let {
		readDesign,
		applyDesign
	}: {
		readDesign: () => QRStyle;
		applyDesign: (design: QRStyle) => void;
	} = $props();

	let styles = $state<QRStylePreset[]>([]);
	let name = $state('');
	let selectedId = $state('');
	let pending = $state(true);
	let loaded = $state(false);
	let error = $state('');
	let message = $state('');
	const selectedStyle = $derived(styles.find((style) => style.id === selectedId));

	async function loadStyles(signal?: AbortSignal) {
		pending = true;
		error = '';
		try {
			const response = await fetch('/api/qr-styles', { signal });
			if (!response.ok) throw new Error('Could not load saved QR styles.');
			styles = (await response.json()).styles;
			loaded = true;
		} catch {
			if (!signal?.aborted) error = 'Could not load saved QR styles.';
		} finally {
			pending = false;
		}
	}

	onMount(() => {
		const request = new AbortController();
		void loadStyles(request.signal);
		return () => request.abort();
	});

	async function saveStyle(event: SubmitEvent) {
		event.preventDefault();
		if (pending || !name.trim()) return;
		pending = true;
		error = message = '';
		try {
			const response = await fetch('/api/qr-styles', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ name, design: readDesign() })
			});
			const result = await response.json();
			if (!response.ok) throw new Error(result.error || 'Could not save QR style.');
			styles = [result.style, ...styles];
			selectedId = result.style.id;
			name = '';
			message = 'Style saved.';
		} catch (err) {
			error = err instanceof Error ? err.message : 'Could not save QR style.';
		} finally {
			pending = false;
		}
	}

	async function removeStyle() {
		if (pending || !selectedStyle) return;
		const { id } = selectedStyle;
		pending = true;
		error = message = '';
		try {
			const response = await fetch(`/api/qr-styles?id=${encodeURIComponent(id)}`, {
				method: 'DELETE'
			});
			if (!response.ok && response.status !== 404) throw new Error('Could not remove QR style.');
			styles = styles.filter((style) => style.id !== id);
			selectedId = '';
			message = 'Style removed.';
		} catch {
			error = 'Could not remove QR style.';
		} finally {
			pending = false;
		}
	}
</script>

<section class="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
	<h3 class="text-lg font-semibold">Saved QR styles</h3>
	<p class="text-sm text-slate-600">
		Reuse colors, shapes, and frames. QR content and logos stay separate.
	</p>
	{#if loaded}
		{#if styles.length}
			<div class="space-y-2">
				<label class="grid gap-1.5 text-sm font-semibold">
					Saved style
					<select class="w-full min-w-0 font-normal" bind:value={selectedId} disabled={pending}>
						<option value="">Choose a style</option>
						{#each styles as style (style.id)}
							<option value={style.id}>{style.name}</option>
						{/each}
					</select>
				</label>
				<div class="flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold">
					<button
						type="button"
						class="text-indigo-700 hover:underline"
						disabled={!selectedStyle || pending}
						onclick={() => {
							if (!selectedStyle) return;
							applyDesign(selectedStyle.design);
							error = '';
							message = 'Style applied.';
						}}>Apply style</button
					>
					<button
						type="button"
						class="text-red-700 hover:underline"
						disabled={!selectedStyle || pending}
						onclick={removeStyle}>Remove style</button
					>
				</div>
			</div>
		{/if}
		<form class="space-y-2" onsubmit={saveStyle}>
			<label class="grid gap-1.5 text-sm font-semibold">
				New style name
				<input
					class="w-full font-normal"
					type="text"
					maxlength="60"
					required
					bind:value={name}
					disabled={pending}
				/>
			</label>
			<button
				class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
				disabled={pending || !name.trim()}>Save current style</button
			>
		</form>
	{:else if pending}
		<p role="status" class="text-sm text-slate-600">Loading styles…</p>
	{:else}
		<button
			type="button"
			onclick={() => loadStyles()}
			class="text-sm font-semibold text-indigo-700 hover:underline">Try again</button
		>
	{/if}
	{#if error}<p role="alert" class="text-sm text-red-700">{error}</p>{/if}
	<p role="status" class="text-sm text-slate-600">{message}</p>
</section>

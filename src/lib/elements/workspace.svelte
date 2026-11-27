<script lang="ts">
	import { page } from '$app/state';
	import type { AuthUser } from '$lib/stores/authStore';
	import Nav from './nav/nav.svelte';
	import type { Snippet } from 'svelte';

	let { user, children }: { user: AuthUser; children: Snippet } = $props();
	const section = $derived.by(() => {
		if (page.url.pathname === '/settings') return 'settings';
		if (page.url.pathname === '/campaign') return 'create';
		if (page.url.pathname.startsWith('/campaign/')) return '';
		return page.url.searchParams.get('view') === 'statistics'
			? 'statistics'
			: page.url.searchParams.get('view') === 'archive'
				? 'archive'
				: 'library';
	});
	const links = [
		{ id: 'library', href: '/', label: 'My QR codes' },
		{ id: 'statistics', href: '/?view=statistics', label: 'Statistics' },
		{ id: 'archive', href: '/?view=archive', label: 'Archive' },
		{ id: 'settings', href: '/settings', label: 'Account settings' }
	];
</script>

<Nav account={user} />
<div
	class="min-h-[calc(100vh-5rem)] bg-slate-50 text-slate-950 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]"
>
	<aside
		class="border-b border-slate-200 bg-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r"
	>
		<div class="px-4 py-4 sm:px-6 lg:px-5">
			<a
				href="/campaign"
				aria-current={section === 'create' ? 'page' : undefined}
				class="inline-flex justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 lg:w-full"
				>+ Create QR code</a
			>
		</div>
		<nav aria-label="Workspace" class="flex flex-wrap gap-1 px-4 pb-3 sm:px-6 lg:flex-col lg:px-4">
			{#each links as link}
				<a
					href={link.href}
					aria-current={section === link.id ? 'page' : undefined}
					class="rounded-lg px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 aria-[current=page]:bg-indigo-50 aria-[current=page]:text-indigo-700"
					>{link.label}</a
				>
			{/each}
		</nav>
	</aside>
	<div class="min-w-0">
		{@render children()}
	</div>
</div>

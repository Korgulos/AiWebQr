<script lang="ts">
	import CampaignCsvImport from './campaign-csv-import.svelte';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import { campaignPurposes } from '$lib/campaign-purposes';
	import CampaignQRPreview from './campaign-qr-preview.svelte';
	import LocalDate from './local-date.svelte';
	import WorkspaceStatistics from './workspace-statistics.svelte';
	import type { PageData } from '../../routes/$types';

	let { data }: { data: PageData } = $props();
	type Campaign = NonNullable<PageData['library']>[number];

	let search = $state('');
	let selected = $state<string[]>([]);
	let bulkFolder = $state('');
	let confirmArchive = $state(false);
	let bulkNotice = $state('');
	let status = $state('');
	let purposeFilter = $state('');
	let folderFilter = $state('');
	let folderName = $state('');
	let folderNotice = $state('');
	let removingFolder = $state<{ id: string; name: string } | null>(null);
	let copiedId = $state('');
	let copyError = $state('');
	let order = $state('newest');
	let currentPage = $state(1);
	let busy = $state('');
	let actionError = $state('');
	let deleting = $state<Campaign | null>(null);
	let pageSize = $state(12);
	const archive = $derived(data.view === 'archive');
	const statistics = $derived(data.view === 'statistics');
	const folders = $derived(data.folders ?? []);
	const selectedFolder = $derived(folders.find((folder) => folder.id === folderFilter));
	const pro = $derived(data.user?.subscription === true);

	const title = $derived(statistics ? 'Statistics' : archive ? 'Archived QR codes' : 'My QR codes');
	const purposes = $derived(
		campaignPurposes.filter((purpose) =>
			data.library?.some((item) => (item.purpose ?? 'url') === purpose.id)
		)
	);
	const results = $derived.by(() => {
		const query = search.trim().toLocaleLowerCase();
		const matches = (data.library ?? []).filter(
			(item) =>
				(!status || item.status === status) &&
				(!purposeFilter || (item.purpose ?? 'url') === purposeFilter) &&
				(!folderFilter || (item.folder_id ?? 'unfiled') === folderFilter) &&
				(!query ||
					item.title.toLocaleLowerCase().includes(query) ||
					item.description?.toLocaleLowerCase().includes(query))
		);
		if (order === 'name') return matches.sort((a, b) => a.title.localeCompare(b.title));
		if (order === 'activity') return matches.sort((a, b) => b.openings - a.openings);
		if (order === 'oldest') return matches.reverse();
		return matches;
	});
	const totalPages = $derived(Math.max(1, Math.ceil(results.length / pageSize)));
	const shownPage = $derived(Math.min(currentPage, totalPages));
	const visibleCodes = $derived(results.slice((shownPage - 1) * pageSize, shownPage * pageSize));

	const visibleIds = $derived(visibleCodes.map((campaign) => campaign.id));
	const selectedOnPage = $derived(visibleIds.filter((id) => selected.includes(id)));
	const allSelected = $derived(
		visibleIds.length > 0 && selectedOnPage.length === visibleIds.length
	);

	$effect(() => {
		const ids = visibleIds;
		untrack(() => {
			const remaining = selected.filter((id) => ids.includes(id));
			if (remaining.length !== selected.length) selected = remaining;
		});
	});

	function selectCampaign(id: string, checked: boolean) {
		selected = checked ? [...selected, id] : selected.filter((value) => value !== id);
	}

	function resetFilters() {
		search = '';
		status = '';
		purposeFilter = '';
		folderFilter = '';
		order = 'newest';
		currentPage = 1;
	}

	async function copyLink(id: string, link: string) {
		copiedId = '';
		copyError = '';
		try {
			await navigator.clipboard.writeText(link);
			copiedId = id;
		} catch {
			copyError = 'Could not copy the link. You can select it from the campaign details.';
		}
	}

	function openConfirmation(node: HTMLDialogElement) {
		node.showModal();
	}

	async function updateSelected(action: 'archive' | 'restore' | 'move') {
		if (busy || !selectedOnPage.length) return;
		busy = 'bulk';
		actionError = bulkNotice = '';
		try {
			const response = await fetch('/api/campaigns/bulk', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					action,
					campaigns: selectedOnPage,
					folder: bulkFolder || null
				})
			});
			const result = await response.json().catch(() => null);
			if (!response.ok) throw new Error(result?.error || 'Could not update selected campaigns.');
			confirmArchive = false;
			selected = [];
			await invalidateAll();
			currentPage = shownPage;
			bulkNotice = `${result.updated} ${result.updated === 1 ? 'campaign' : 'campaigns'} ${action === 'move' ? 'moved' : action === 'restore' ? 'restored as paused' : 'archived'}.`;
		} catch (error) {
			actionError = error instanceof Error ? error.message : 'Could not update selected campaigns.';
		} finally {
			busy = '';
		}
	}

	async function updateFolder(
		method: 'POST' | 'PATCH' | 'DELETE',
		campaign?: string,
		folder?: string | null
	) {
		if (busy) return;
		busy = 'folder';
		actionError = folderNotice = '';
		try {
			const endpoint = '/api/campaigns/folders';
			const response = await fetch(
				method === 'DELETE' ? `${endpoint}?id=${encodeURIComponent(folder ?? '')}` : endpoint,
				{
					method,
					headers: { 'Content-Type': 'application/json' },
					body:
						method === 'DELETE'
							? undefined
							: JSON.stringify(method === 'POST' ? { name: folderName } : { campaign, folder })
				}
			);
			if (!response.ok) {
				const failure = await response.json().catch(() => null);
				throw new Error(failure?.error || 'Could not update folders.');
			}
			if (method === 'DELETE') {
				if (bulkFolder === folder) bulkFolder = '';
				folderFilter = '';
				removingFolder = null;
			}
			if (method === 'POST') folderName = '';
			await invalidateAll();
			currentPage = shownPage;
			folderNotice =
				method === 'POST'
					? 'Folder created.'
					: method === 'DELETE'
						? 'Folder removed.'
						: 'Campaign folder updated.';
		} catch (error) {
			actionError = error instanceof Error ? error.message : 'Could not update folders.';
		} finally {
			busy = '';
		}
	}

	async function updateCampaign(id: string, nextStatus?: string) {
		if (busy) return;
		busy = id;
		actionError = '';
		try {
			const response = await fetch(nextStatus ? '/api/campaigns/field' : '/api/campaigns', {
				method: nextStatus ? 'PATCH' : 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(
					nextStatus ? { id, field: 'status', value: nextStatus } : { id, confirmation: 'DELETE' }
				)
			});
			if (!response.ok) {
				const failure = await response.json().catch(() => null);
				throw new Error(failure?.error || 'Could not update the campaign.');
			}
			deleting = null;
			await invalidateAll();
			currentPage = shownPage;
		} catch (error) {
			actionError = error instanceof Error ? error.message : 'Could not update the campaign.';
		} finally {
			busy = '';
		}
	}
</script>

<main
	id="main-content"
	tabindex="-1"
	class="mx-auto max-w-[90rem] space-y-6 px-4 py-8 sm:px-8 lg:py-10"
	class:winter-backdrop={data.winterHoliday}
>
	<header class="flex flex-wrap items-end justify-between gap-4" class:winter-scene={data.winterHoliday}>
		<div>
			<h1 class="winter-title text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
			<p class="winter-description mt-2 text-slate-600">
				{statistics
					? 'See how people open your tracked QR links.'
					: archive
						? 'Review archived campaigns or restore them as paused.'
						: 'Find, edit and organize the QR campaigns saved to your account.'}
			</p>
		</div>
		{#if !statistics && !archive}
			<div class="flex flex-wrap gap-2 text-sm font-semibold">
				<a
					href="/qr-gen"
					class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-indigo-700 hover:bg-indigo-50"
					>Standard generator</a
				>
				<a
					href="/arte-qr-gen"
					class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-indigo-700 hover:bg-indigo-50"
					>Artistic generator</a
				>
			</div>
		{/if}
	</header>

	{#if actionError && !deleting && !removingFolder && !confirmArchive}
		<p role="alert" class="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
			{actionError}
		</p>
	{/if}

	{#if copyError}<p
			role="alert"
			class="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700"
		>
			{copyError}
		</p>{/if}
	<p role="status" class="sr-only">{copiedId ? 'Link copied to clipboard.' : ''}</p>

	<p role="status" class="sr-only">{bulkNotice}</p>

	{#if statistics && data.analytics}
		<WorkspaceStatistics analytics={data.analytics} />
	{:else if data.library}
		{#if !archive}<CampaignCsvImport folders={pro ? folders : []} />{/if}
		{#if pro || folders.length}
			<section
				aria-label="Campaign folders"
				class="flex flex-wrap items-end gap-4 rounded-2xl border border-slate-200 bg-white p-4"
			>
				<label class="grid min-w-0 gap-1.5 text-sm font-semibold">
					Folder
					<select
						bind:value={folderFilter}
						onchange={() => (currentPage = 1)}
						class="max-w-full font-normal sm:max-w-64"
					>
						<option value="">All folders</option>
						<option value="unfiled">No folder</option>
						{#each folders as folder (folder.id)}
							<option value={folder.id}>{folder.name}</option>
						{/each}
					</select>
				</label>
				{#if pro && !archive}
					<form
						class="flex min-w-0 flex-wrap items-end gap-2"
						onsubmit={(event) => {
							event.preventDefault();
							void updateFolder('POST');
						}}
					>
						<label class="grid min-w-0 gap-1.5 text-sm font-semibold">
							New folder name
							<input
								class="min-w-0 font-normal"
								type="text"
								maxlength="60"
								required
								bind:value={folderName}
							/>
						</label>
						<button
							type="submit"
							class="rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
							disabled={!!busy || !folderName.trim()}>Create folder</button
						>
					</form>
					{#if selectedFolder}
						<button
							type="button"
							class="py-2.5 text-sm font-semibold text-red-700 hover:underline"
							disabled={!!busy}
							onclick={() => {
								actionError = '';
								removingFolder = selectedFolder ?? null;
							}}>Remove selected folder</button
						>
					{/if}
				{/if}
				<p role="status" class="sr-only">{folderNotice}</p>
			</section>
		{/if}
		{#if data.library.length}
			<section
				aria-label="Find QR codes"
				class="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4"
			>
				<label class="grid min-w-0 grow basis-52 gap-1.5 text-sm font-semibold">
					Search QR codes
					<input
						type="search"
						placeholder="Search by name or description"
						bind:value={search}
						oninput={() => (currentPage = 1)}
						class="w-full font-normal"
					/>
				</label>
				{#if !archive}
					<label class="grid gap-1.5 text-sm font-semibold">
						Status
						<select bind:value={status} onchange={() => (currentPage = 1)} class="font-normal">
							<option value="">All statuses</option>
							<option value="active">Active</option>
							<option value="paused">Paused</option>
						</select>
					</label>
				{/if}
				{#if purposes.length}
					<label class="grid gap-1.5 text-sm font-semibold">
						QR type
						<select
							bind:value={purposeFilter}
							onchange={() => (currentPage = 1)}
							class="font-normal"
						>
							<option value="">All types</option>
							{#each purposes as purpose (purpose.id)}
								<option value={purpose.id}>{purpose.label}</option>
							{/each}
						</select>
					</label>
				{/if}
				<label class="grid gap-1.5 text-sm font-semibold">
					Sort by
					<select bind:value={order} onchange={() => (currentPage = 1)} class="font-normal">
						<option value="newest">Newest first</option>
						<option value="oldest">Oldest first</option>
						<option value="name">Name (A–Z)</option>
						<option value="activity">Most openings (30 days)</option>
					</select>
				</label>
				<label class="grid gap-1.5 text-sm font-semibold">
					Codes per page
					<select bind:value={pageSize} onchange={() => (currentPage = 1)} class="font-normal">
						<option value={12}>12</option>
						<option value={24}>24</option>
						<option value={48}>48</option>
					</select>
				</label>
			</section>
			<p role="status" class="text-sm text-slate-600">
				{results.length}
				{results.length === 1 ? 'campaign' : 'campaigns'}
			</p>
			{#if results.length}
				{#if pro}
					<section
						aria-label="Bulk campaign actions"
						class="flex flex-wrap items-end gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm"
					>
						<label class="flex items-center gap-2 self-center font-semibold">
							<input
								type="checkbox"
								checked={allSelected}
								indeterminate={selectedOnPage.length > 0 && !allSelected}
								disabled={!!busy}
								onchange={(event) =>
									(selected = event.currentTarget.checked ? [...visibleIds] : [])}
							/>
							Select this page
						</label>
						{#if selectedOnPage.length}
							<span class="self-center text-slate-600">{selectedOnPage.length} selected</span>
							{#if folders.length}
								<label class="grid min-w-0 gap-1.5 font-semibold">
									Destination folder
									<select
										bind:value={bulkFolder}
										disabled={!!busy}
										class="max-w-full font-normal sm:max-w-64"
									>
										<option value="">No folder</option>
										{#each folders as folder (folder.id)}
											<option value={folder.id}>{folder.name}</option>
										{/each}
									</select>
								</label>
								<button
									type="button"
									disabled={!!busy}
									onclick={() => updateSelected('move')}
									class="rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-semibold text-indigo-700 hover:bg-indigo-50"
									>Move selected</button
								>
							{/if}
							<button
								type="button"
								disabled={!!busy}
								onclick={() => {
									if (archive) void updateSelected('restore');
									else {
										actionError = '';
										confirmArchive = true;
									}
								}}
								class="rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-semibold text-indigo-700 hover:bg-indigo-50"
							>
								{archive ? 'Restore as paused' : 'Archive selected'}
							</button>
						{/if}
					</section>
				{/if}
				<ul class="grid gap-4 xl:grid-cols-2 2xl:grid-cols-3">
					{#each visibleCodes as campaign (campaign.id)}
						{@const link =
							campaign.public_token && !campaign.qr_payload
								? `${page.url.origin}/api/campaigns/redirect?token=${encodeURIComponent(campaign.public_token)}`
								: ''}
						{@const payload = campaign.qr_payload || link}
						{@const purpose = campaignPurposes.find(
							(item) => item.id === (campaign.purpose ?? 'url')
						)}
						<li
							class="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
						>
							{#if pro}
								<label class="mb-3 flex items-center gap-2 text-sm font-medium">
									<input
										type="checkbox"
										checked={selectedOnPage.includes(campaign.id)}
										disabled={!!busy}
										onchange={(event) => selectCampaign(campaign.id, event.currentTarget.checked)}
									/>
									<span>Select<span class="sr-only"> {campaign.title}</span></span>
								</label>
							{/if}
							<div class="flex items-start gap-4">
								{#if payload}
									<div class="size-24 shrink-0 rounded-lg bg-slate-50">
										<CampaignQRPreview content={payload} />
									</div>
								{/if}
								<div class="min-w-0">
									<p class="text-sm text-slate-600">
										{purpose?.label ?? campaign.purpose ?? 'Website link'} · {campaign.qr_payload
											? 'Direct'
											: link
												? 'Tracked'
												: 'Link unavailable'}
									</p>
									<h2 class="mt-1 break-words text-lg font-bold">
										<a
											class="hover:text-indigo-700 hover:underline"
											href={`/campaign/${campaign.id}`}>{campaign.title}</a
										>
									</h2>
									{#if campaign.description}<p
											class="mt-1 line-clamp-2 break-words text-sm text-slate-600"
										>
											{campaign.description}
										</p>{/if}
									<div class="mt-2 text-sm text-slate-500">
										<LocalDate value={campaign.created_at} dateOnly />
									</div>
								</div>
							</div>
							{#if link}
								<p class="pt-4 text-sm text-slate-600">
									<strong class="font-semibold tabular-nums text-slate-900"
										>{campaign.openings.toLocaleString()}</strong
									>
									{campaign.openings === 1 ? 'opening' : 'openings'} in the last 30 days
								</p>
							{/if}
							{#if pro && folders.length}
								<label class="mt-4 grid min-w-0 gap-1.5 text-sm font-semibold">
									<span>Folder<span class="sr-only"> for {campaign.title}</span></span>
									{#key campaign.folder_id}
										<select
											class="w-full min-w-0 font-normal"
											value={campaign.folder_id ?? ''}
											disabled={!!busy}
											onchange={(event) => {
												const select = event.currentTarget;
												const folder = select.value || null;
												select.value = campaign.folder_id ?? '';
												void updateFolder('PATCH', campaign.id, folder);
											}}
										>
											<option value="">No folder</option>
											{#each folders as folder (folder.id)}
												<option value={folder.id}>{folder.name}</option>
											{/each}
										</select>
									{/key}
								</label>
							{:else if campaign.folder_id}
								<p class="mt-3 break-words text-sm text-slate-600">
									{folders.find((folder) => folder.id === campaign.folder_id)?.name}
								</p>
							{/if}
							<div class="mt-auto pt-4">
								<div class="mb-3 flex flex-wrap gap-3 text-sm font-semibold text-indigo-700">
									<a href={`/campaign/${campaign.id}`} class="hover:underline">Manage</a>
									{#if link}
										<a
											href={`/?view=statistics&campaign=${encodeURIComponent(campaign.id)}`}
											class="hover:underline">Statistics</a
										>
										{#if campaign.link_available}
											<button
												type="button"
												onclick={() => copyLink(campaign.id, link)}
												class="hover:underline"
											>
												{copiedId === campaign.id ? 'Copied' : 'Copy link'}
											</button>
										{/if}
									{/if}
								</div>
								<div
									class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm"
								>
									{#if archive}
										<button
											type="button"
											class="font-semibold text-indigo-700 hover:underline"
											disabled={!!busy}
											onclick={() => updateCampaign(campaign.id, 'paused')}
											>Restore as paused</button
										>
									{:else}
										{#key campaign.status}
											<select
												aria-label={`Status for ${campaign.title}`}
												value={campaign.status}
												disabled={!!busy}
												onchange={(event) => {
													const select = event.currentTarget;
													const nextStatus = select.value;
													select.value = campaign.status;
													void updateCampaign(campaign.id, nextStatus);
												}}
											>
												<option value="active">Active</option>
												<option value="paused">Paused</option>
												<option value="archived">Archive</option>
											</select>
										{/key}
									{/if}
									<button
										type="button"
										class="font-semibold text-red-700 hover:underline"
										disabled={!!busy}
										aria-label={`Delete ${campaign.title}`}
										onclick={() => {
											actionError = '';
											deleting = campaign;
										}}>Delete</button
									>
								</div>
							</div>
						</li>
					{/each}
				</ul>
				{#if totalPages > 1}
					<nav
						aria-label="QR code pages"
						class="flex flex-wrap items-center justify-center gap-4 text-sm"
					>
						<button
							type="button"
							class="rounded-lg border border-slate-200 bg-white px-4 py-2"
							disabled={shownPage === 1}
							onclick={() => (currentPage = shownPage - 1)}>Previous</button
						>
						<span>Page {shownPage} of {totalPages}</span>
						<button
							type="button"
							class="rounded-lg border border-slate-200 bg-white px-4 py-2"
							disabled={shownPage === totalPages}
							onclick={() => (currentPage = shownPage + 1)}>Next</button
						>
					</nav>
				{/if}
			{:else}
				<div class="rounded-2xl border border-slate-200 bg-white p-8 text-center">
					<h2 class="text-lg font-semibold">No matching campaigns</h2>
					<button
						type="button"
						onclick={resetFilters}
						class="mt-3 font-semibold text-indigo-700 hover:underline">Clear filters</button
					>
				</div>
			{/if}
		{:else}
			<section
				class="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center"
			>
				<h2 class="text-xl font-semibold">
					{archive ? 'No archived campaigns' : 'No QR campaigns yet'}
				</h2>
				<p class="mx-auto mt-2 max-w-md text-slate-600">
					{archive
						? 'Archived campaigns appear here.'
						: 'Create a campaign to save your QR designs and manage the content they open.'}
				</p>
				<a
					href={archive ? '/' : '/campaign'}
					class="mt-5 inline-flex rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
				>
					{archive ? 'My QR codes' : 'Create a QR code'}
				</a>
			</section>
		{/if}
	{:else}
		<section role="alert" class="rounded-2xl border border-amber-200 bg-amber-50 p-5">
			<h2 class="font-semibold">{title} could not load</h2>
			<button
				type="button"
				onclick={() => invalidateAll()}
				class="mt-2 font-semibold text-indigo-700 hover:underline">Try again</button
			>
		</section>
	{/if}
</main>

{#if deleting}
	<dialog
		use:openConfirmation
		oncancel={(event) => {
			if (busy) event.preventDefault();
			else deleting = null;
		}}
		aria-labelledby="delete-campaign-title"
		aria-describedby="delete-campaign-description"
		class="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-6 text-slate-950 shadow-xl backdrop:bg-black/60"
	>
		<h2 id="delete-campaign-title" class="text-xl font-semibold">Delete campaign?</h2>
		<p id="delete-campaign-description" class="mt-3 break-words">
			Delete “{deleting.title}” and its analytics, saved QR codes and files? This cannot be undone.
		</p>
		{#if actionError}<p role="alert" class="mt-3 text-red-600">{actionError}</p>{/if}
		<div class="mt-6 flex justify-end gap-3">
			<button
				type="button"
				class="rounded-lg border px-5 py-2"
				disabled={!!busy}
				onclick={() => (deleting = null)}>Cancel</button
			>
			<button
				type="button"
				class="rounded-lg bg-red-700 px-5 py-2 font-semibold text-white hover:bg-red-800"
				disabled={!!busy}
				onclick={() => deleting && updateCampaign(deleting.id)}
				>{busy ? 'Deleting…' : 'Delete campaign'}</button
			>
		</div>
	</dialog>
{/if}

{#if removingFolder}
	<dialog
		use:openConfirmation
		oncancel={(event) => {
			if (busy) event.preventDefault();
			else removingFolder = null;
		}}
		aria-labelledby="remove-folder-title"
		aria-describedby="remove-folder-description"
		class="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-6 text-slate-950 shadow-xl backdrop:bg-black/60"
	>
		<h2 id="remove-folder-title" class="text-xl font-semibold">Remove folder?</h2>
		<p id="remove-folder-description" class="mt-3 break-words">
			Campaigns in “{removingFolder.name}” will move to No folder.
		</p>
		{#if actionError}<p role="alert" class="mt-3 text-red-600">{actionError}</p>{/if}
		<div class="mt-6 flex justify-end gap-3">
			<button
				type="button"
				class="rounded-lg border px-5 py-2"
				disabled={!!busy}
				onclick={() => (removingFolder = null)}>Cancel</button
			>
			<button
				type="button"
				class="rounded-lg bg-red-700 px-5 py-2 font-semibold text-white hover:bg-red-800"
				disabled={!!busy}
				onclick={() => void updateFolder('DELETE', undefined, removingFolder?.id)}
				>{busy ? 'Removing…' : 'Remove folder'}</button
			>
		</div>
	</dialog>
{/if}

{#if confirmArchive}
	<dialog
		use:openConfirmation
		oncancel={(event) => {
			if (busy) event.preventDefault();
			else confirmArchive = false;
		}}
		aria-labelledby="bulk-archive-title"
		aria-describedby="bulk-archive-description"
		class="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-6 text-slate-950 shadow-xl backdrop:bg-black/60"
	>
		<h2 id="bulk-archive-title" class="text-xl font-semibold">Archive selected campaigns?</h2>
		<p id="bulk-archive-description" class="mt-3">
			Tracked links in the selected campaigns will stop opening their destinations.
		</p>
		{#if actionError}<p role="alert" class="mt-3 text-red-600">{actionError}</p>{/if}
		<div class="mt-6 flex justify-end gap-3">
			<button
				type="button"
				class="rounded-lg border px-5 py-2"
				disabled={!!busy}
				onclick={() => (confirmArchive = false)}>Cancel</button
			>
			<button
				type="button"
				class="rounded-lg bg-indigo-600 px-5 py-2 font-semibold text-white hover:bg-indigo-700"
				disabled={!!busy}
				onclick={() => updateSelected('archive')}>{busy ? 'Archiving…' : 'Archive selected'}</button
			>
		</div>
	</dialog>
{/if}

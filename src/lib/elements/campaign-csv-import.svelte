<script lang="ts">
	import { invalidateAll } from '$app/navigation';

	let { folders }: { folders: { id: string; name: string }[] } = $props();

	type PreviewRow = {
		line: number;
		title: string;
		url: string;
		description?: string;
		error?: string;
	};
	type ImportResult = { created: number; rows: { line: number; id?: string; error?: string }[] };

	let file = $state<File>();
	let folder = $state('');
	let rows = $state<PreviewRow[]>([]);
	let result = $state<ImportResult>();
	let requestId = $state('');
	let busy = $state('');
	let retry = $state(false);
	let error = $state('');
	let validCount = $derived(rows.filter((row) => !row.error).length);
	let outcomes = $derived(new Map(result?.rows.map((row) => [row.line, row])));

	function chooseFile(event: Event) {
		file = (event.currentTarget as HTMLInputElement).files?.[0];
		rows = [];
		result = undefined;
		requestId = '';
		error = '';
	}

	async function submit(mode: 'preview' | 'create') {
		if (!file || busy) return;
		busy = mode;
		error = '';

		try {
			if (mode === 'preview') {
				rows = [];
				result = undefined;
				requestId = crypto.randomUUID();
			}
			const query = new URLSearchParams({ mode });
			if (mode === 'create' && folder) query.set('folder', folder);
			if (mode === 'create') retry = true;
			const response = await fetch('/api/campaigns/import?' + query, {
				method: 'POST',
				body: file,
				headers: { 'Content-Type': 'application/octet-stream', 'Idempotency-Key': requestId }
			});
			const data = await response.json();
			if (!response.ok) {
				if (response.status < 500) retry = false;
				throw new Error(data.error);
			}

			if (mode === 'preview') {
				rows = data.rows;
			} else {
				result = data;
				retry = false;
				if (data.created) {
					await invalidateAll().catch(() => {
						error = 'Import completed. Refresh the dashboard to see the new campaigns.';
					});
				}
			}
		} catch (failure) {
			error = retry
				? 'Could not confirm the import. Retry to recover the result without creating duplicates.'
				: failure instanceof Error
					? failure.message
					: 'Could not read the CSV.';
		} finally {
			busy = '';
		}
	}
</script>

<details class="rounded-xl border border-slate-200 bg-white p-4">
	<summary class="cursor-pointer font-semibold text-indigo-700">Import campaigns from CSV</summary>
	<div class="mt-4 space-y-4">
		<p class="text-sm text-slate-600">
			Upload a UTF-8 CSV with <code>title,url</code> or <code>title,url,description</code> headers. Up
			to 100 rows and 256 KB. Campaigns are created as active in file order until your plan limit is
			reached.
		</p>
		<div class="flex flex-wrap items-end gap-3">
			<label class="grid gap-1 text-sm font-medium">
				CSV file
				<input
					type="file"
					accept=".csv,text/csv"
					onchange={chooseFile}
					disabled={!!busy || retry}
				/>
			</label>
			<button
				type="button"
				class="rounded-lg border px-3 py-2 text-sm font-semibold text-indigo-700 disabled:opacity-50"
				disabled={!file || !!busy || retry || !!result}
				onclick={() => submit('preview')}
			>
				{busy === 'preview' ? 'Loading preview…' : 'Preview CSV'}
			</button>
		</div>

		{#if error}<p role="alert" class="text-sm text-red-700">{error}</p>{/if}
		{#if rows.length}
			<p role="status" class="text-sm font-medium">
				{#if result}
					{result.created} created, {result.rows.length - result.created} skipped.
				{:else}
					{validCount} valid, {rows.length - validCount} invalid.
				{/if}
			</p>
			<div class="max-h-96 overflow-auto rounded-lg border">
				<table class="w-full text-left text-sm">
					<thead class="bg-slate-50">
						<tr>
							<th scope="col" class="p-2">CSV line</th>
							<th scope="col" class="p-2">Campaign</th>
							<th scope="col" class="p-2">Destination</th>
							<th scope="col" class="p-2">Status</th>
						</tr>
					</thead>
					<tbody>
						{#each rows as row (row.line)}
							{@const outcome = outcomes.get(row.line)}
							<tr class="border-t">
								<td class="p-2 align-top">{row.line}</td>
								<td class="max-w-64 break-all p-2 align-top">{row.title || '—'}</td>
								<td class="max-w-80 break-all p-2 align-top">{row.url || '—'}</td>
								<td class="p-2 align-top">
									{#if outcome?.id}
										<a class="text-indigo-700 underline" href="/campaign/{outcome.id}"
											>Open campaign</a
										>
									{:else}
										{outcome?.error ?? row.error ?? 'Ready'}
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			{#if !result}
				<div class="flex flex-wrap items-end gap-3">
					<label class="grid gap-1 text-sm font-medium">
						Destination folder
						<select
							class="rounded-lg border px-3 py-2"
							bind:value={folder}
							disabled={!!busy || retry}
						>
							<option value="">No folder</option>
							{#each folders as item (item.id)}
								<option value={item.id}>{item.name}</option>
							{/each}
						</select>
					</label>
					<button
						type="button"
						class="rounded-lg bg-indigo-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
						disabled={!validCount || !!busy}
						onclick={() => submit('create')}
					>
						{busy === 'create' ? 'Creating…' : retry ? 'Retry import' : 'Create valid campaigns'}
					</button>
				</div>
			{/if}
		{/if}
	</div>
</details>

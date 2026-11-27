<script lang="ts">
	import { invalidateAll } from '$app/navigation';

	let {
		domain,
		enabled
	}: {
		domain: { hostname: string; challenge: string; verified: boolean } | null;
		enabled: boolean;
	} = $props();
	let hostname = $state('');
	let pending = $state(false);
	let error = $state('');

	async function updateDomain(action: 'register' | 'verify') {
		pending = true;
		error = '';
		try {
			const result = await fetch('/api/account/domain', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ action, hostname })
			});
			if (!result.ok) {
				const data = await result.json().catch(() => null);
				throw new Error(data?.error || 'Could not update the QR domain.');
			}
			hostname = '';
			await invalidateAll();
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'Could not update the QR domain.';
		} finally {
			pending = false;
		}
	}
</script>

<section class="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
	<h2 class="text-xl font-semibold">Custom QR domain</h2>
	{#if !enabled}
		<p class="text-slate-600">Custom domain setup is unavailable in this environment.</p>
	{:else if domain?.verified}
		<p class="break-all text-slate-600">
			<strong>{domain.hostname}</strong> is verified. Select it in a campaign’s tracking link settings
			when creating a QR image.
		</p>
	{:else}
		{#if domain}
			<p class="text-slate-600">
				Add the TXT record below at your DNS provider. The site administrator must also attach <strong
					class="break-all">{domain.hostname}</strong
				> to the Vercel project.
			</p>
			<dl class="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
				<div>
					<dt class="font-semibold">TXT name</dt>
					<dd class="break-all font-mono">_qrgen-me.{domain.hostname}</dd>
				</div>
				<div>
					<dt class="font-semibold">TXT value</dt>
					<dd class="break-all font-mono">{domain.challenge}</dd>
				</div>
			</dl>
			<button
				type="button"
				class="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white"
				disabled={pending}
				onclick={() => updateDomain('verify')}>Verify domain</button
			>
		{/if}
		<form
			class="flex flex-wrap items-end gap-3"
			onsubmit={(event) => {
				event.preventDefault();
				void updateDomain('register');
			}}
		>
			<label class="grid min-w-0 grow gap-1.5 text-sm font-semibold">
				{domain ? 'Replace pending domain' : 'Domain name'}
				<input
					type="text"
					maxlength="254"
					placeholder="qr.example.com"
					required
					bind:value={hostname}
					disabled={pending}
				/>
			</label>
			<button
				type="submit"
				class="rounded-lg border border-slate-200 bg-white px-4 py-2.5 font-semibold text-indigo-700"
				disabled={pending || !hostname.trim()}>{domain ? 'Replace' : 'Register domain'}</button
			>
		</form>
	{/if}
	{#if pending}<p role="status" class="text-sm text-slate-600">Updating domain…</p>{/if}
	{#if error}<p role="alert" class="text-sm text-red-700">{error}</p>{/if}
</section>

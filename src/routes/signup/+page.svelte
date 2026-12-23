<script lang="ts">
	import Nav from '$lib/elements/nav/nav.svelte';
	import SocialSignIn from '$lib/elements/social-sign-in.svelte';

	import { enhance } from '$app/forms';
	import { trackAnalytics } from '$lib/client/analytics';
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
	let loading = $state(false);
	const fieldClass =
		'mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900';
</script>

<svelte:head><title>Create a Free QR Campaign Account | QR Gen Me</title></svelte:head>
<Nav showSignup={false} />
<main id="main-content" tabindex="-1" class="min-h-[80vh] bg-slate-50 text-slate-900">
	<div
		class="mx-auto grid max-w-6xl items-start gap-10 px-5 py-12 sm:py-20 lg:grid-cols-[1.2fr_1fr] lg:gap-16"
	>
		<section class="rounded-3xl bg-indigo-950 p-7 text-white sm:p-12">
			<h1 class="text-4xl font-bold tracking-tight sm:text-5xl">
				Keep your QR codes useful after you print.
			</h1>
			<p class="mt-5 text-lg leading-8 text-indigo-100">
				Create a free QR Gen Me account to save your campaigns and update where your printed codes
				send visitors.
			</p>
			<dl class="mt-8 space-y-5 border-t border-indigo-400/40 pt-7">
				<div>
					<dt class="font-semibold">Update your destination</dt>
					<dd class="mt-1 text-indigo-100">
						Change the link behind a campaign without reprinting its QR code.
					</dd>
				</div>
				<div>
					<dt class="font-semibold">Keep your campaigns organized</dt>
					<dd class="mt-1 text-indigo-100">
						Manage up to three active campaigns from your free workspace.
					</dd>
				</div>
			</dl>
			<a
				class="mt-8 inline-block font-semibold text-indigo-100 underline underline-offset-4"
				href="/pricing">Compare Free and Pro plans</a
			>
		</section>
		<section class="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
			{#if data.user}
				<h2 class="text-2xl font-bold">Your workspace is ready</h2>
				<a
					class="mt-6 inline-block rounded-lg bg-indigo-700 px-5 py-3 font-semibold text-white"
					href="/">Open your workspace</a
				>
			{:else}
				<h2 class="text-2xl font-bold">Create your free account</h2>
				<p class="mb-5 mt-2 text-slate-600">No payment details required.</p>
				<SocialSignIn />
				<form
					method="POST"
					use:enhance={() => {
						loading = true;
						return async ({ result, update }) => {
							try {
								if (result.type === 'redirect') trackAnalytics('sign_up', { method: 'email' });
								await update();
							} finally {
								loading = false;
							}
						};
					}}
					class="space-y-4"
				>
					<label class="block font-medium"
						>Name<input
							class={fieldClass}
							name="name"
							value={form?.name ?? ''}
							autocomplete="name"
							required
							minlength="2"
							maxlength="30"
						/></label
					>
					<label class="block font-medium"
						>Email<input
							class={fieldClass}
							name="email"
							value={form?.email ?? ''}
							type="email"
							autocomplete="email"
							required
							maxlength="60"
						/></label
					>
					<label class="block font-medium"
						>Password
						<input
							class={fieldClass}
							name="password"
							type="password"
							autocomplete="new-password"
							required
							minlength="8"
							maxlength="72"
							aria-describedby="password-help"
						/>
						<span id="password-help" class="mt-2 block text-sm font-normal text-slate-600"
							>Use at least 8 characters, including uppercase, lowercase and a number.</span
						>
					</label>
					{#if form?.message}<p role="alert" class="rounded-lg bg-red-50 p-3 text-red-800">
							{form.message}
						</p>{/if}
					<button
						disabled={loading}
						class="w-full rounded-lg bg-indigo-700 px-5 py-3 font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
						>{loading ? 'Creating account…' : 'Create free account'}</button
					>
				</form>
				<p class="mt-5 text-sm text-slate-600">
					Already have an account? <a class="font-semibold text-indigo-700 underline" href="/login"
						>Sign in</a
					>
				</p>
			{/if}
		</section>
	</div>
</main>

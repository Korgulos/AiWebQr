<script lang="ts">
	import Nav from '$lib/elements/nav/nav.svelte';
	import PaddleCheckout from '$lib/elements/paddle-checkout.svelte';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
</script>

<svelte:head><title>Pro checkout | QR Gen Me</title></svelte:head>
<Nav account={data.user ?? undefined} />
<main id="main-content" tabindex="-1" class="min-h-[calc(100vh-4rem)] bg-slate-50 px-0 py-8 text-slate-900 sm:px-6 sm:py-12">
	<div class="mx-auto max-w-5xl">
		<header class="mb-6 px-4 sm:px-0">
			<a href="/settings" class="text-sm font-semibold text-indigo-700 hover:underline">← Account settings</a>
			<h1 class="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">QR Gen Me Pro</h1>
		</header>
		<PaddleCheckout clientToken={data.clientToken} sandbox={data.sandbox} transactionId={data.transactionId} />
	</div>
</main>

<script module lang="ts">
	type CheckoutSettings = {
		successUrl: string;
		displayMode: 'inline';
		frameTarget: string;
		frameInitialHeight: string;
		frameStyle: string;
		theme: 'light' | 'dark';
		allowLogout?: boolean;
	};
	type Paddle = {
		Environment: { set: (environment: 'sandbox') => void };
		Initialize: (options: {
			token: string;
			checkout: { settings: CheckoutSettings };
			eventCallback: (event: CheckoutEvent) => void;
		}) => void;
		Checkout: {
			open: (options: { transactionId: string; settings: CheckoutSettings; customer?: { email: string } }) => void;
			close: () => void;
		};
	};
	type CheckoutEvent = { name: string; data?: Order };
	let sdk: Promise<Paddle> | undefined;
	let initialized = false;
	let listener: ((event: CheckoutEvent) => void) | undefined;

	function loadPaddle() {
		return sdk ??= new Promise<Paddle>((resolve, reject) => {
			const script = document.createElement('script');
			script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
			script.async = true;
			const fail = () => {
				script.remove();
				sdk = undefined;
				reject(new Error('Paddle.js unavailable'));
			};
			script.onerror = fail;
			script.onload = () => {
				const paddle = (window as Window & { Paddle?: Paddle }).Paddle;
				if (paddle) resolve(paddle);
				else fail();
			};
			document.head.append(script);
		});
	}
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { trackAnalytics } from '$lib/client/analytics';

	let { clientToken, sandbox, transactionId, email, paymentUpdate, oncomplete }: {
		clientToken: string;
		sandbox: boolean;
		transactionId: string;
		email?: string;
		paymentUpdate?: boolean;
		oncomplete?: () => void;
	} = $props();
	let error = $state('');
	let loaded = $state(false);
	let order = $state<Order>();
	type Order = {
		transaction_id: string;
		currency_code: string;
		totals: { subtotal: number; tax: number; total: number; discount?: number; credit?: number; balance?: number };
		recurring_totals?: { total: number } | null;
		items: { billing_cycle?: { interval: string; frequency: number } | null }[];
	};
	const pro = { item_id: 'qr-gen-me-pro', item_name: 'QR Gen Me Pro' };

	const price = (amount: number, currency: string) =>
		new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'code' }).format(amount);

	function renewal(cycle: NonNullable<Order['items'][number]['billing_cycle']>) {
		return cycle.frequency === 1 ? `every ${cycle.interval}` : `every ${cycle.frequency} ${cycle.interval}s`;
	}

	onMount(() => {
		let active = true;
		let paddle: Paddle | undefined;
		let measuredCheckout = false;
		let measuredPurchase = false;
		const receive = ({ name, data: payload }: CheckoutEvent) => {
			const isProCheckout = !sandbox && !paymentUpdate && payload?.transaction_id === transactionId;
			if (name === 'checkout.loaded') {
				loaded = true;
				if (!measuredCheckout && isProCheckout) {
					measuredCheckout = true;
					trackAnalytics('begin_checkout', { items: [pro] });
				}
			}
			if (payload?.totals && payload.currency_code && Array.isArray(payload.items)) order = payload;
			if (name === 'checkout.completed') {
				if (
					!measuredPurchase && isProCheckout && payload?.totals && /^[A-Z]{3}$/.test(payload.currency_code)
				) {
					const { subtotal, discount = 0, tax } = payload.totals;
					const value = Number((subtotal - discount).toFixed(3));
					if (Number.isFinite(value) && value >= 0 && Number.isFinite(tax)) {
						measuredPurchase = true;
						trackAnalytics('purchase', {
							transaction_id: transactionId,
							currency: payload.currency_code,
							value,
							tax,
							items: [{ ...pro, price: value, quantity: 1 }]
						});
					}
				}
				oncomplete?.();
			}
			if (name === 'checkout.error') unavailable();
		};
		const unavailable = () => {
			error = 'Checkout could not load. Close checkout and try again.';
		};
		void loadPaddle().then((instance) => {
			if (!active) return;
			paddle = instance;
			listener = receive;
			const settings: CheckoutSettings = {
				displayMode: 'inline',
				frameTarget: 'paddle-checkout-frame',
				frameInitialHeight: '450',
				frameStyle: 'width:100%;min-width:312px;border:0;background:transparent;',
				theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
				...(email ? { allowLogout: false } : {}),
				successUrl: new URL(paymentUpdate ? '/settings' : '/settings?billing=complete', window.location.origin).href
			};
			const autoOpen = !initialized && new URL(location.href).searchParams.get('_ptxn') === transactionId;
			if (!initialized) {
				if (sandbox) paddle.Environment.set('sandbox');
				paddle.Initialize({ token: clientToken, checkout: { settings }, eventCallback: (event) => listener?.(event) });
				initialized = true;
			}
			if (!autoOpen) paddle.Checkout.open({ transactionId, settings, ...(email ? { customer: { email } } : {}) });
		}).catch(unavailable);
		return () => {
			active = false;
			if (listener === receive) {
				listener = undefined;
				paddle?.Checkout.close();
			}
		};
	});
</script>

<div class="grid items-start gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
	<section class="mx-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:mx-0 sm:p-6" aria-labelledby="order-heading">
		<h2 id="order-heading" class="text-lg font-semibold">{paymentUpdate ? 'Payment method' : 'Order summary'}</h2>
		<p class="mt-1 text-sm text-slate-600">{paymentUpdate ? 'Update the payment method for your QR Gen Me Pro subscription.' : 'Ad-free QR redirects, custom domains and advanced analytics.'}</p>
		{#if order}
			{@const { totals, currency_code, recurring_totals } = order}
			{@const cycle = order.items[0]?.billing_cycle}
			<dl class="mt-6 space-y-3 text-sm">
				<div class="flex justify-between gap-4"><dt>Subtotal</dt><dd>{price(totals.subtotal, currency_code)}</dd></div>
				{#if totals.discount}
					<div class="flex justify-between gap-4"><dt>Discount</dt><dd>{price(-totals.discount, currency_code)}</dd></div>
				{/if}
				<div class="flex justify-between gap-4"><dt>Tax</dt><dd>{price(totals.tax, currency_code)}</dd></div>
				{#if totals.credit}
					<div class="flex justify-between gap-4"><dt>Credit</dt><dd>{price(-totals.credit, currency_code)}</dd></div>
				{/if}
				<div class="flex justify-between gap-4 border-t border-slate-200 pt-3 font-semibold">
					<dt>Due today</dt><dd>{price(totals.balance ?? totals.total, currency_code)}</dd>
				</div>
			</dl>
			{#if !paymentUpdate && cycle && recurring_totals}
				<p class="mt-4 text-sm text-slate-600">Renews at {price(recurring_totals.total, currency_code)} {renewal(cycle)}.</p>
			{/if}
		{/if}
	</section>

	<section class="min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm sm:p-4" aria-labelledby="payment-heading">
		<h2 id="payment-heading" class="px-4 pt-4 text-lg font-semibold">Payment details</h2>
		{#if error}
			<p role="alert" class="p-4 text-sm text-red-700">{error}</p>
		{:else if !loaded}
			<p role="status" class="p-4 text-sm text-slate-600">Loading secure checkout…</p>
		{/if}
		<div class="paddle-checkout-frame"></div>
	</section>
</div>

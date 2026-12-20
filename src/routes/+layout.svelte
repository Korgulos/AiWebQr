<script lang="ts">
	import '../app.css';
	import CookiePreferences from '$lib/elements/cookie-preferences.svelte';
	import { newsDescription, newsTitle } from '$lib/news';
	import { homeTitle, qrTools } from '$lib/qr-tools';
	import { page } from '$app/state';
	import { authStore } from '$lib/stores/authStore';
	import { afterNavigate, invalidateAll } from '$app/navigation';
	import { onMount } from 'svelte';
	import {
		readAnalyticsPreference,
		saveAnalyticsPreference,
		trackAnalyticsPage
	} from '$lib/client/analytics';
	import type { LayoutProps } from './$types';
	import type { PageServerData as ArticlePageData } from './[...pagePath]/$types';
	let { children, data }: LayoutProps = $props();
	let mounted = $state(false);
	let analyticsPreference = $state<ReturnType<typeof readAnalyticsPreference>>();
	let showDetailedPreferences = $state(false);
	const showCookiePreferences = $derived(
		mounted &&
			data.analyticsId &&
			page.route.id &&
			!['/view/[id]', '/analytics-draft'].includes(page.route.id)
	);
	function setAnalyticsPreference(preference: 'allow' | 'deny') {
		saveAnalyticsPreference(preference);
		analyticsPreference = preference;
		showDetailedPreferences = false;
	}
	afterNavigate(() => {
		showDetailedPreferences = false;
	});
	$effect(() => {
		if (mounted && data.analyticsId && analyticsPreference === 'allow') {
			trackAnalyticsPage(data.analyticsId, page.url, page.route.id, article?.path);
		}
	});
	const signupTitle = 'Create a Free QR Campaign Account | QR Gen Me';
	const publicDescriptions: Record<string, string> = {
		...Object.fromEntries(qrTools.map((tool) => [`/${tool.slug}`, tool.description])),
		'/': 'Free QR code generator with custom colors, logos and shapes. Create QR codes online and download PNG or SVG files without signing up.',
		'/arte-qr-gen':
			'Turn a photo or GIF into an artistic QR code. Download a static PNG or an animated GIF, and try ready-to-use examples for events and invitations.',
		'/pricing':
			'Compare QR Gen Me Free and Pro plans. Create static QR codes for free, or get more campaigns, custom QR domains, and advanced scan analytics with Pro.',
		'/guides': newsDescription,
		'/signup':
			'Create a free QR Gen Me account to manage QR campaigns and update where your printed QR codes send visitors.',
		'/terms': 'Read the QR Gen Me terms of service.',
		'/refund': 'Learn how to request a refund for QR Gen Me Pro.',
		'/cookies': 'See which cookies QR Gen Me uses and manage your analytics preferences.',
		'/privacy':
			'Read how QR Gen Me handles account information, QR campaigns and sign-in data, and how to contact us about your privacy.'
	};
	const socialPages: Record<string, { title: string; image: string; alt: string }> = {
		'/cookies': {
			title: 'Cookie Policy | QR Gen Me',
			image: 'home',
			alt: 'QR Gen Me — Custom QR codes with artistic designs.'
		},
		'/privacy': {
			title: 'Privacy Policy | QR Gen Me',
			image: 'home',
			alt: 'QR Gen Me — Custom QR codes with artistic designs.'
		},
		'/': {
			title: homeTitle,
			image: 'home',
			alt: 'QR Gen Me — Small code. Endless possibilities. Custom QR codes with artistic designs.'
		},
		'/arte-qr-gen': {
			title: 'Free Artistic & Animated QR Code Generator | QR Gen Me',
			image: 'artistic',
			alt: 'QR Gen Me Artistic QR — Make a code. Make it art. Images and animated GIFs.'
		},
		'/pricing': {
			title: 'Pricing & Plans | QR Gen Me',
			image: 'home',
			alt: 'QR Gen Me — Custom QR codes with artistic designs.'
		},
		'/wifi-qr-code-generator': {
			title: 'Free WiFi QR Code Generator | QR Gen Me',
			image: 'wifi',
			alt: 'QR Gen Me Wi-Fi QR — One scan. You’re connected.'
		},
		'/vcard-qr-code-generator': {
			title: 'Free vCard QR Code Generator for Contacts | QR Gen Me',
			image: 'vcard',
			alt: 'QR Gen Me vCard QR — One scan. A new connection.'
		},
		'/qr-code-with-logo': {
			title: 'QR Code Generator with Logo | QR Gen Me',
			image: 'logo',
			alt: 'QR Gen Me — Your code. Your signature. Custom logos, colors and frames.'
		}
	};
	const article = $derived(
		page.route.id === '/[...pagePath]' && page.status === 200
			? (page.data.post as ArticlePageData['post'] | undefined)
			: undefined
	);
	const articleCover = $derived(
		article ? (page.data.coverImage as ArticlePageData['coverImage'] | undefined) : undefined
	);
	const publicRoute = $derived(
		['/guides', '/signup'].includes(page.route.id ?? '') || Boolean(article)
	);
	const showSnow = $derived(
		data.winterHoliday &&
			page.status === 200 &&
			(['/', '/qr-gen', '/arte-qr-gen', '/[tool=qrTool]', '/guides', '/pricing'].includes(page.route.id ?? '') ||
				Boolean(article))
	);
	let snowPaused = $state(false);
	const snowflakes = Array.from({ length: 22 }, (_, index) => ({
		left: (index * 37 + 3) % 100,
		size: 3 + (index % 4),
		delay: -((index * 1709) % 11000),
		duration: 8500 + (index % 8) * 900,
		drift: index % 2 ? 32 : -22
	}));
	const social = $derived(socialPages[page.url.pathname] || socialPages['/']);
	const socialTitle = $derived(
		article
			? `${article.title} | QR Gen Me`
			: page.route.id === '/guides'
				? newsTitle
				: page.route.id === '/signup'
					? signupTitle
					: social.title
	);
	const socialImage = $derived(
		articleCover?.url ?? `https://www.qr-gen-me.com/og/${social.image}.png`
	);
	const socialImageAlt = $derived(articleCover?.alt ?? social.alt);
	const indexable = $derived(
		page.status === 200 &&
			(publicRoute || (!data.user && Object.hasOwn(publicDescriptions, page.url.pathname)))
	);
	const description = $derived(
		article?.description ||
			publicDescriptions[page.url.pathname] ||
			'Manage your QR Gen Me account and QR code campaigns.'
	);
	const canonical = $derived(`https://www.qr-gen-me.com${article?.path || page.url.pathname}`);
	$effect(() => {
		authStore.setUser(data.user);
	});
	onMount(() => {
		analyticsPreference = readAnalyticsPreference();
		mounted = true;
		const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
		const current = document.cookie
			.split('; ')
			.find((row) => row.startsWith('qr_timezone='))
			?.slice('qr_timezone='.length);
		if (zone && current !== encodeURIComponent(zone)) {
			document.cookie = `qr_timezone=${encodeURIComponent(zone)}; Path=/; SameSite=Lax; Max-Age=31536000`;
			void invalidateAll();
		}
		try {
			localStorage.removeItem('user');
		} catch {
			/* Storage may be disabled. Sessions use cookies. */
		}
	});
</script>

<svelte:head>
	<meta name="description" content={description} />
	{#if indexable}
		<link rel="canonical" href={canonical} />
		<meta property="og:url" content={canonical} />
		<meta property="og:site_name" content="QR Gen Me" />
		<meta property="og:type" content={article ? 'article' : 'website'} />
		{#if article}
			{#if article.published_at}
				<meta property="article:published_time" content={article.published_at.toISOString()} />
			{/if}
			<meta property="article:modified_time" content={article.updated_at.toISOString()} />
		{/if}
		<meta property="og:title" content={socialTitle} />
		<meta property="og:description" content={description} />
		<meta property="og:image" content={socialImage} />
		<meta property="og:image:secure_url" content={socialImage} />
		{#if !articleCover}
			<meta property="og:image:type" content="image/png" />
			<meta property="og:image:width" content="1200" />
			<meta property="og:image:height" content="630" />
		{/if}
		<meta property="og:image:alt" content={socialImageAlt} />
		<meta name="twitter:card" content="summary_large_image" />
		<meta name="twitter:title" content={socialTitle} />
		<meta name="twitter:description" content={description} />
		<meta name="twitter:image" content={socialImage} />
		<meta name="twitter:image:alt" content={socialImageAlt} />
	{:else}
		<meta name="robots" content="noindex, nofollow" />
	{/if}
	<meta name="color-scheme" content="light dark" />
	<meta name="theme-color" media="(prefers-color-scheme: light)" content="#ffffff" />
	<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0b1220" />
</svelte:head>
{@render children()}
{#if showSnow}
	{#if !snowPaused}
		<div class="holiday-snow" aria-hidden="true">
			{#each snowflakes as flake (flake.left)}
				<span
					style:left="{flake.left}%"
					style:--flake-size="{flake.size}px"
					style:--flake-delay="{flake.delay}ms"
					style:--flake-duration="{flake.duration}ms"
					style:--flake-drift="{flake.drift}px"
				></span>
			{/each}
		</div>
	{/if}
	<button
		type="button"
		class="holiday-snow-toggle fixed bottom-3 right-3 z-40 min-h-11 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
		onclick={() => (snowPaused = !snowPaused)}
	>
		{snowPaused ? 'Resume snow' : 'Pause snow'}
	</button>
{/if}

{#if showCookiePreferences}
	{#if page.route.id === '/cookies' || showDetailedPreferences}
		<CookiePreferences
			inline={page.route.id === '/cookies'}
			preference={analyticsPreference}
			save={setAnalyticsPreference}
		/>
	{:else if !analyticsPreference}
		<section
			aria-labelledby="cookie-notice-heading"
			class="fixed inset-x-3 bottom-3 z-50 mx-auto max-h-[calc(100dvh-1.5rem)] max-w-xl overflow-auto rounded-xl border border-slate-200 bg-white p-4 shadow-lg sm:p-5"
		>
			<h2 id="cookie-notice-heading" class="font-semibold text-slate-950">Cookies on QR Gen Me</h2>
			<p class="mt-1 text-sm text-slate-700">
				Essential cookies keep the site working. Optional analytics cookies help us understand how
				people use it. See our <a class="underline" href="/cookies">Cookie Policy</a>.
			</p>
			<div class="mt-3 flex flex-wrap items-center gap-2">
				<button
					type="button"
					class="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-50"
					onclick={() => {
						setAnalyticsPreference('deny');
						showDetailedPreferences = true;
					}}>Reject optional</button
				>
				<button
					type="button"
					class="ml-auto rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
					onclick={() => setAnalyticsPreference('allow')}>Accept all</button
				>
			</div>
		</section>
	{/if}
{/if}

<style>
	.holiday-snow {
		position: fixed;
		z-index: 45;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
	}

	.holiday-snow span {
		position: absolute;
		top: -0.75rem;
		width: var(--flake-size);
		height: var(--flake-size);
		border-radius: 50%;
		background: #ffffff;
		box-shadow: 0 0 3px rgb(54 81 112 / 65%);
		animation: holiday-snowfall var(--flake-duration) linear var(--flake-delay) infinite;
	}

	@media (prefers-color-scheme: light) {
		.holiday-snow span {
			background: #dcecff;
			box-shadow: 0 0 2px 1px rgb(54 81 112 / 48%);
		}
	}

	@keyframes holiday-snowfall {
		0% { opacity: 0; }
		8%, 92% { opacity: 0.85; }
		100% {
			transform: translate(var(--flake-drift), calc(100vh + 1.5rem));
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.holiday-snow,
		.holiday-snow-toggle {
			display: none;
		}
	}
</style>

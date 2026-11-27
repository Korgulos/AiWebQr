<script lang="ts">
	const cookies = [
		['qr_session', 'Essential', 'Keeps you signed in to QR Gen Me.', 'Up to 7 days'],
		[
			'qr_oauth_google, qr_oauth_microsoft',
			'Essential',
			'Secures the sign-in flow when you choose Google or Microsoft.',
			'Up to 10 minutes'
		],
		[
			'qr_pending_social_link',
			'Essential',
			'Secures an account connection while you confirm your identity.',
			'Up to 10 minutes'
		],
		[
			'qr_timezone',
			'Essential',
			'Displays campaign activity and dates in your browser’s time zone.',
			'Up to 1 year'
		],
		[
			'qr_analytics',
			'Essential',
			'Remembers your choice about optional analytics.',
			'Up to 1 year'
		],
		[
			'qr_analytics_signup',
			'Analytics',
			'Records a completed social registration after you return to QR Gen Me.',
			'Up to 2 minutes'
		],
		[
			'qrgenme_ga, qrgenme_ga_*',
			'Analytics',
			'Google Analytics distinguishes browsers and sessions.',
			'Up to 2 years from the most recent update'
		]
	];
</script>

<svelte:head><title>Cookie Policy | QR Gen Me</title></svelte:head>

<main class="mx-auto max-w-3xl px-5 pb-8 pt-12 text-slate-700">
	<a href="/" class="text-sm font-semibold text-indigo-600">← QR Gen Me</a>
	<h1 class="mt-8 text-3xl font-bold tracking-tight text-slate-950">Cookie Policy</h1>
	<p class="mt-4 leading-7">
		Cookies are small files that a site can store in your browser. QR Gen Me uses them for sign-in,
		security and site settings. If you allow optional analytics, Google Analytics uses cookies to
		measure visits and actions such as QR downloads, registrations and completed Pro checkouts.
	</p>
	<div class="mt-6 overflow-x-auto rounded-lg border border-slate-200">
		<table class="w-full text-left text-sm">
			<caption class="sr-only">Cookies set by QR Gen Me and Google Analytics on this site</caption>
			<thead class="bg-slate-50 text-slate-900">
				<tr>
					<th scope="col" class="p-3">Cookie</th>
					<th scope="col" class="p-3">Category</th>
					<th scope="col" class="p-3">Purpose</th>
					<th scope="col" class="p-3">Duration</th>
				</tr>
			</thead>
			<tbody>
				{#each cookies as [name, category, purpose, duration] (name)}
					<tr class="border-t border-slate-200 align-top">
						<th scope="row" class="p-3 font-mono text-xs font-medium text-slate-950">{name}</th>
						<td class="p-3">{category}</td>
						<td class="p-3">{purpose}</td>
						<td class="p-3">{duration}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<h2 class="mt-8 text-xl font-semibold text-slate-950">Cookies from other services</h2>
	<p class="mt-3 leading-7">
		Paddle may use cookies when you open checkout. Google and Microsoft apply their own cookie
		policies when you choose their sign-in services. See the
		<a href="https://www.paddle.com/legal/privacy" class="underline">Paddle privacy policy</a>,
		<a href="https://policies.google.com/privacy" class="underline">Google privacy policy</a> and
		<a href="https://privacy.microsoft.com/privacystatement" class="underline"
			>Microsoft privacy statement</a
		>.
	</p>
	<p class="mt-3 leading-7">
		Learn more about
		<a href="https://policies.google.com/technologies/partner-sites" class="underline"
			>how Google processes data from sites that use its services</a
		>
		and how QR Gen Me handles information in our
		<a href="/privacy" class="underline">Privacy Policy</a>.
	</p>
	<p class="mt-3 leading-7">
		You can change your analytics choice below when Google Analytics is available. Browser settings
		also let you block or delete cookies. Blocking essential cookies can prevent sign-in.
	</p>
</main>

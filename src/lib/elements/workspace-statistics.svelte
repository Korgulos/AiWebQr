<script lang="ts">
	import { formatCalendarDate } from '$lib/local-time';
	import type { PageData } from '../../routes/$types';

	let { analytics }: { analytics: NonNullable<PageData['analytics']> } = $props();
	const weekly = $derived(analytics.days === 365);
	const chart = $derived.by(() => {
		if (!weekly) return analytics.daily.map(({ day, total }) => ({ from: day, to: day, total }));
		const weeks = [];
		for (let start = 0; start < analytics.daily.length; start += 7) {
			const days = analytics.daily.slice(start, start + 7);
			weeks.push({
				from: days[0].day,
				to: days[days.length - 1].day,
				total: days.reduce((total, day) => total + day.total, 0)
			});
		}
		return weeks;
	});
	const peak = $derived(Math.max(1, ...chart.map((bucket) => bucket.total)));
	const exportUrl = $derived(
		`/api/campaigns/analytics/export?${new URLSearchParams({
			days: String(analytics.days),
			campaign: analytics.campaign
		})}`
	);
	const totals = $derived(
		analytics.daily.reduce(
			(result, day) => ({
				total: result.total + day.total,
				visitors: result.visitors + day.visitors,
				bots: result.bots + day.bots
			}),
			{ total: 0, visitors: 0, bots: 0 }
		)
	);
</script>

{#key `${analytics.days}:${analytics.campaign}`}
	<form
		method="GET"
		action="/"
		class="flex flex-wrap items-end gap-4 rounded-2xl border border-slate-200 bg-white p-5"
	>
		<input type="hidden" name="view" value="statistics" />
		<label class="grid min-w-0 gap-1.5 text-sm font-semibold">
			QR campaign
			<select name="campaign" value={analytics.campaign} class="max-w-full font-normal sm:max-w-72">
				<option value="">All campaigns</option>
				{#each analytics.campaigns as campaign}
					<option value={campaign.id}>{campaign.title}</option>
				{/each}
			</select>
		</label>
		<label class="grid gap-1.5 text-sm font-semibold">
			Date range
			<select name="days" value={analytics.days} class="font-normal">
				<option value={7}>Last 7 days</option>
				<option value={30}>Last 30 days</option>
				{#if analytics.pro}<option value={365}>Last 365 days</option>{/if}
			</select>
		</label>
		<button
			class="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
			>Apply filters</button
		>
		{#if analytics.pro}
			<a
				href={exportUrl}
				download
				class="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
				>Download CSV</a
			>
		{/if}
	</form>
{/key}

<div class="grid gap-4 sm:grid-cols-3">
	{#each [{ label: 'Link openings', value: totals.total }, { label: 'Daily visitor estimates', value: totals.visitors }, { label: 'Bots and previews', value: totals.bots }] as metric}
		<section class="rounded-2xl border border-slate-200 bg-white p-5">
			<h2 class="text-sm font-semibold text-slate-600">{metric.label}</h2>
			<p class="mt-3 text-3xl font-bold tabular-nums">{metric.value.toLocaleString()}</p>
		</section>
	{/each}
</div>

<section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
	<h2 class="text-xl font-semibold">Link openings over time</h2>
	<p class="mt-1 text-sm text-slate-600">
		{weekly ? 'Weekly' : 'Daily'} activity in your local time zone
	</p>
	{#if totals.total > 0}
		<div
			class="mt-6 flex h-40 items-end gap-px border-b border-slate-200 {weekly ? '' : 'sm:gap-2'}"
			aria-hidden="true"
		>
			{#each chart as bucket (bucket.from)}
				<div
					class="min-w-0 flex-1 rounded-t bg-indigo-500"
					title={`${formatCalendarDate(bucket.from)}${bucket.to !== bucket.from ? ` – ${formatCalendarDate(bucket.to)}` : ''}: ${bucket.total} openings`}
					style:height={`${(bucket.total / peak) * 100}%`}
				></div>
			{/each}
		</div>
		<div class="mt-2 flex justify-between gap-3 text-sm text-slate-500">
			<span>{formatCalendarDate(analytics.daily[0].day)}</span>
			<span>{formatCalendarDate(analytics.daily[analytics.daily.length - 1].day)}</span>
		</div>
		<details class="mt-5 text-sm">
			<summary class="cursor-pointer font-semibold text-indigo-700">View daily numbers</summary>
			<ul class="mt-3 grid gap-2 sm:grid-cols-2">
				{#each analytics.daily as day (day.day)}
					<li>{formatCalendarDate(day.day)} · {day.total} openings</li>
				{/each}
			</ul>
		</details>
	{:else}
		<p class="mt-5 rounded-xl bg-slate-50 p-5 text-slate-600">No activity for this selection.</p>
	{/if}
</section>
{#if analytics.pro}
	<section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
		<h2 class="text-xl font-semibold">Openings by device</h2>
		<p class="mt-1 text-sm text-slate-600">
			For the selected campaigns and period, excluding identified bots.
		</p>
		{#if analytics.devices.length}
			<dl class="mt-4 divide-y divide-slate-100">
				{#each analytics.devices as device (device.device)}
					<div class="flex justify-between gap-3 py-2">
						<dt class="capitalize">{device.device}</dt>
						<dd class="font-semibold tabular-nums">{device.total.toLocaleString()}</dd>
					</div>
				{/each}
			</dl>
		{:else}
			<p class="mt-4 text-slate-600">No device activity for this selection.</p>
		{/if}
	</section>
{/if}

<p class="text-sm leading-6 text-slate-600">
	Link openings include bots, previews and visits to shared tracking links. Visitor estimates are
	summed per campaign and day. Direct QR codes have no scan tracking.
</p>

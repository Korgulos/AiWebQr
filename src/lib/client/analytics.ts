import { analyticsPreferenceCookie, analyticsSignupCookie } from '$lib/analytics';
import { qrTools } from '$lib/qr-tools';
import type { ContentType } from '$lib/qr-content';

type Preference = 'allow' | 'deny';
type AnalyticsEvents = {
	qr_download: {
		generator: 'standard' | 'artistic';
		file_format: 'png' | 'svg' | 'gif';
		qr_type?: ContentType;
	};
	sign_up: { method: 'email' | 'google' | 'microsoft' };
	begin_checkout: { items: { item_id: string; item_name: string }[] };
	purchase: {
		transaction_id: string;
		currency: string;
		value: number;
		tax: number;
		items: { item_id: string; item_name: string; price: number; quantity: number }[];
	};
};

declare global {
	interface Window {
		dataLayer?: IArguments[];
		[key: `ga-disable-${string}`]: boolean | undefined;
	}
}
const advertisingConsent = {
	ad_storage: 'denied',
	ad_user_data: 'denied',
	ad_personalization: 'denied'
};
const toolPaths = new Set(qrTools.map(({ slug }) => `/${slug}`));
const marketingParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id'];
let tagId: string | undefined;
let active = false;
let currentPage: string | undefined;
let currentReferrer = '';

function gtag(..._command: unknown[]) {
	(window.dataLayer ??= []).push(arguments);
}

function readCookie(name: string) {
	return document.cookie
		.split('; ')
		.find((cookie) => cookie.startsWith(`${name}=`))
		?.slice(name.length + 1);
}

function writeCookie(name: string, value: string, maxAge: number) {
	const secure = location.protocol === 'https:' ? '; Secure' : '';
	document.cookie = `${name}=${value}; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function readAnalyticsPreference(): Preference | undefined {
	const preference = readCookie(analyticsPreferenceCookie);
	if (preference === 'allow' || preference === 'deny') return preference;
}

export function saveAnalyticsPreference(preference: Preference) {
	writeCookie(analyticsPreferenceCookie, preference, 31_536_000);
	if (preference === 'deny') {
		stopAnalytics();
		for (const cookie of document.cookie.split('; ')) {
			const name = cookie.split('=', 1)[0];
			if (/^qrgenme_ga(?:_[A-Z0-9]+)?$/.test(name)) writeCookie(name, '', 0);
		}
		writeCookie(analyticsSignupCookie, '', 0);
	}
}

function stopAnalytics() {
	if (!active || !tagId) return;
	active = false;
	window[`ga-disable-${tagId}`] = true;
	gtag('consent', 'update', { ...advertisingConsent, analytics_storage: 'denied' });
}

function pageLocation(url: URL, routeId: string, firstPage: boolean, articlePath?: string) {
	const path =
		articlePath ??
		(toolPaths.has(url.pathname) ? url.pathname : routeId.replace(/\[[^/\]]+\]/g, 'detail'));
	const safe = new URL(path, url.origin);
	if (firstPage) {
		for (const name of marketingParams) {
			const value = url.searchParams.get(name);
			if (value && /^[a-z0-9_-]{1,80}$/i.test(value)) safe.searchParams.set(name, value);
		}
	}
	return safe.href;
}

function externalReferrer() {
	if (!document.referrer) return '';
	const referrer = new URL(document.referrer);
	return ['https:', 'http:'].includes(referrer.protocol) ? referrer.origin : '';
}

export function trackAnalyticsPage(
	id: string,
	url: URL,
	routeId: string | null,
	articlePath?: string
) {
	if (
		readAnalyticsPreference() !== 'allow' ||
		!routeId ||
		routeId === '/view/[id]' ||
		(routeId === '/[...pagePath]' && !articlePath) ||
		routeId === '/analytics-draft' ||
		routeId === '/admin' ||
		routeId.startsWith('/admin/')
	) {
		stopAnalytics();
		return;
	}
	const page = pageLocation(url, routeId, !currentPage, articlePath);
	if (active && currentPage && new URL(currentPage).pathname === new URL(page).pathname) return;
	currentReferrer = currentPage ?? externalReferrer();
	currentPage = page;
	gtag('set', {
		page_location: currentPage,
		page_referrer: currentReferrer,
		page_title: new URL(page).pathname
	});
	if (!active) {
		window[`ga-disable-${id}`] = false;
		if (!tagId) gtag('consent', 'default', { ...advertisingConsent, analytics_storage: 'denied' });
		gtag('consent', 'update', { ...advertisingConsent, analytics_storage: 'granted' });
		if (!tagId) {
			tagId = id;
			gtag('js', new Date());
			gtag('config', id, {
				send_page_view: false,
				allow_google_signals: false,
				allow_ad_personalization_signals: false,
				cookie_domain: 'none',
				cookie_prefix: 'qrgenme'
			});
			const script = document.createElement('script');
			script.async = true;
			script.referrerPolicy = 'no-referrer';
			script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
			document.head.append(script);
		}
		active = true;
	}
	gtag('event', 'page_view');
	const method = readCookie(analyticsSignupCookie);
	if (method === 'google' || method === 'microsoft') {
		writeCookie(analyticsSignupCookie, '', 0);
		trackAnalytics('sign_up', { method });
	}
}

export function trackAnalytics<Event extends keyof AnalyticsEvents>(
	event: Event,
	data: AnalyticsEvents[Event]
) {
	if (active && readAnalyticsPreference() === 'allow') gtag('event', event, data);
}

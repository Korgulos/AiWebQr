import { env } from '$env/dynamic/private';
import { Resolver } from 'node:dns/promises';
import { domainToASCII } from 'node:url';
import { db } from './db';

export function primaryOrigin() {
	const value = env.QR_PRIMARY_ORIGIN;
	if (!value) return null;
	try {
		const url = new URL(value);
		return url.protocol === 'https:' && url.origin === value ? url : null;
	} catch {
		return null;
	}
}

export function domainSetupEnabled() {
	return !!(primaryOrigin() && env.VERCEL_DOMAINS_TOKEN && env.VERCEL_DOMAINS_PROJECT_ID);
}

export function isBrandedHost(hostname: string) {
	const primary = primaryOrigin();
	if (!primary) return false;
	const firstParty = [
		primary.hostname,
		...(env.QR_PRIMARY_HOST_ALIASES || '').split(',').map((host) => host.trim().toLowerCase()),
		env.VERCEL_URL,
		env.VERCEL_BRANCH_URL,
		env.VERCEL_PROJECT_PRODUCTION_URL
	];
	return !firstParty.includes(hostname);
}

export function normalizeDomain(input: unknown) {
	if (typeof input !== 'string' || input.length > 254) return '';
	const name = domainToASCII(input.trim().toLowerCase().replace(/\.$/, ''));
	const labels = name.split('.');
	if (
		name.length > 253 ||
		labels.length < 2 ||
		!/[a-z]/i.test(labels.at(-1) || '') ||
		labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
		!/^[\p{L}\p{N}.-]+\.?$/u.test(input.trim()) ||
		['localhost', 'local', 'internal', 'test', 'invalid', 'example', 'onion'].includes(
			labels.at(-1) || ''
		) ||
		name === 'vercel.app' ||
		name.endsWith('.vercel.app') ||
		!isBrandedHost(name)
	)
		return '';
	return name;
}

export async function ownedDomain(userId: number) {
	const [domain] = await db.query<{
		hostname: string;
		challenge: string;
		verified: boolean;
	}>(
		'SELECT hostname, challenge, verified_at IS NOT NULL AS verified FROM custom_qr_domains WHERE user_id = $1',
		[userId]
	);
	return domain ?? null;
}

export async function verifyDomain(hostname: string, challenge: string) {
	const resolver = new Resolver({ timeout: 2_000, tries: 2 });
	const records = await resolver.resolveTxt(`_qrgen-me.${hostname}`).catch(() => []);
	if (!records.some((parts) => parts.join('') === challenge)) return 'txt';

	const lookup = async (path: string, projectConfig = false) => {
		const url = new URL(path, 'https://api.vercel.com');
		if (env.VERCEL_DOMAINS_TEAM_ID) url.searchParams.set('teamId', env.VERCEL_DOMAINS_TEAM_ID);
		if (projectConfig) url.searchParams.set('projectId', env.VERCEL_DOMAINS_PROJECT_ID!);
		const response = await fetch(url, {
			headers: { Authorization: `Bearer ${env.VERCEL_DOMAINS_TOKEN}` },
			signal: AbortSignal.timeout(5_000),
			redirect: 'error'
		});
		if (response.status === 404) return null;
		if (!response.ok) throw new Error('Unable to check the Vercel domain');
		return response.json();
	};
	const project = encodeURIComponent(env.VERCEL_DOMAINS_PROJECT_ID!);
	const [domain, config] = await Promise.all([
		lookup(`/v9/projects/${project}/domains/${hostname}`),
		lookup(`/v6/domains/${hostname}/config`, true)
	]);
	if (
		domain?.verified !== true ||
		domain.redirect ||
		domain.gitBranch ||
		config?.misconfigured !== false
	) {
		return 'vercel';
	}
	return 'verified';
}

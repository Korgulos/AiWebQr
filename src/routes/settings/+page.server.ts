import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { db } from '$lib/server/db';
import { paddleConfig, paddleSubscription } from '$lib/server/paddle-billing';
import { domainSetupEnabled, ownedDomain } from '$lib/server/qr-domains';
import { activeCampaignLimit } from '$lib/server/campaign-limits';
import type { SocialProvider } from '$lib/social-auth';
export const load: PageServerLoad = async ({ parent, locals, url }) => {
	const { user, socialProviders } = await parent();
	if (!user) redirect(303, '/login?returnTo=%2Fsettings');
	const accounts = socialProviders.length
		? await db.query<{ provider: SocialProvider }>(
				'SELECT provider FROM social_accounts WHERE user_id=$1',
				[locals.user!.user_id]
			)
		: [];
	const [usage] = await db.query<{ active: number }>(
		"SELECT count(*)::int AS active FROM campaigns WHERE user_id = $1 AND status = 'active'",
		[locals.user!.user_id]
	);
	const domainEnabled = domainSetupEnabled();
	const domain =
		user.subscription && domainEnabled ? await ownedDomain(locals.user!.user_id) : null;
	const paddle = paddleConfig();
	const billingEnabled = paddle?.checkout.origin === url.origin;
	const [billing, billingEmail] = billingEnabled
		? await Promise.all([
				paddleSubscription(locals.user!.user_id),
				db.query<{ billing_email: string | null }>(
					'SELECT billing_email FROM users WHERE user_id = $1',
					[locals.user!.user_id]
				)
			])
		: [null, []];
	return {
		billingEnabled,
		billingAnnualEnabled: billingEnabled && Boolean(paddle?.annualPriceId),
		billingHasCustomer: Boolean(billing?.customer_id),
		billingSubscriptionStatus: billing?.status ?? null,
		billingEmail: billingEmail[0]?.billing_email ?? user.email.trim(),
		domainEnabled,
		domain,
		user,
		linkedProviders: accounts.map((account) => account.provider),
		activeCampaigns: usage.active,
		campaignLimit: activeCampaignLimit(user.subscription)
	};
};

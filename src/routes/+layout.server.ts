import { users } from '$lib/server/db';
import type { LayoutServerLoad } from './$types';
import { domainSetupEnabled, ownedDomain } from '$lib/server/qr-domains';
import { socialProviders } from '$lib/server/social-auth';
import { env } from '$env/dynamic/public';
import { analyticsMeasurementId } from '$lib/analytics';

export const load: LayoutServerLoad = async ({ locals }) => {
	const providers = socialProviders();
	const analyticsId = analyticsMeasurementId(env.PUBLIC_GA_MEASUREMENT_ID);
	if (!locals.user)
		return { user: null, socialProviders: providers, brandedDomain: null, analyticsId };
	const user = await users.findById(locals.user.user_id);
	if (!user) return { user: null, socialProviders: providers, brandedDomain: null, analyticsId };
	const { password: _, user_id: __, session_version: ___, ...profile } = user;
	const domain = user.subscription && domainSetupEnabled() ? await ownedDomain(user.user_id) : null;
	return {
		user: profile,
		analyticsId,
		socialProviders: providers,
		brandedDomain: domain?.verified ? domain.hostname : null
	};
};

import { users } from '$lib/server/db';
import type { LayoutServerLoad } from './$types';
import { domainSetupEnabled, ownedDomain } from '$lib/server/qr-domains';
import { socialProviders } from '$lib/server/social-auth';

export const load: LayoutServerLoad = async ({ locals }) => {
	const providers = socialProviders();
	if (!locals.user) return { user: null, socialProviders: providers, brandedDomain: null };
	const user = await users.findById(locals.user.user_id);
	if (!user) return { user: null, socialProviders: providers, brandedDomain: null };
	const { password: _, user_id: __, session_version: ___, ...profile } = user;
	const domain = user.subscription && domainSetupEnabled() ? await ownedDomain(user.user_id) : null;
	return {
		user: profile,
		socialProviders: providers,
		brandedDomain: domain?.verified ? domain.hostname : null
	};
};

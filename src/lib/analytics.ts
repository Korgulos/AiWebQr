export const analyticsPreferenceCookie = 'qr_analytics';
export const analyticsSignupCookie = 'qr_analytics_signup';

export function analyticsMeasurementId(value?: string) {
	const id = value?.trim();
	return id && /^G-[A-Z0-9]+$/.test(id) ? id : undefined;
}

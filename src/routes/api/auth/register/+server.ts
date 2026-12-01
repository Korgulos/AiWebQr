import { json } from '@sveltejs/kit';
import { registerAccount } from '$lib/server/register-account';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, cookies }) => {
	const result = await registerAccount(await request.json().catch(() => null), cookies);
	return json(result.user ?? { error: result.error }, { status: result.status });
};

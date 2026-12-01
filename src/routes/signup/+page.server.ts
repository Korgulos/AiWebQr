import { fail, redirect } from '@sveltejs/kit';
import { registerAccount } from '$lib/server/register-account';
import type { Actions } from './$types';

export const actions: Actions = {
	default: async ({ locals, request, cookies }) => {
		if (locals.user) redirect(303, '/');
		const form = await request.formData();
		const name = form.get('name');
		const email = form.get('email');
		const result = await registerAccount({ name, email, password: form.get('password') }, cookies);
		if (result.status === 201) redirect(303, '/');
		return fail(result.status, {
			message: result.error,
			name: typeof name === 'string' ? name.slice(0, 30) : '',
			email: typeof email === 'string' ? email.slice(0, 60) : ''
		});
	}
};

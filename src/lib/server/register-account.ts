import * as bcrypt from 'bcrypt';
import { createSession, requireSessionSecret } from '$lib/server/session';
import { users } from '$lib/server/db';
import type { Cookies } from '@sveltejs/kit';

function isValidEmail(email: string): boolean {
	const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
	return emailRegex.test(email);
}

function isValidPassword(password: string): boolean {
	// At least 8 characters, 1 uppercase, 1 lowercase, 1 number
	const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
	return passwordRegex.test(password);
}

export async function registerAccount(payload: unknown, cookies: Cookies) {
	try {
		if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
			return { error: 'A valid JSON object is required', status: 400 } as const;
		}
		const { name, email, password } = payload as Record<string, unknown>;

		// Validate input
		if (
			typeof name !== 'string' ||
			typeof email !== 'string' ||
			typeof password !== 'string' ||
			!name.trim() ||
			!email ||
			!password ||
			new TextEncoder().encode(password).length > 72
		) {
			return { error: 'Name, email and password are required', status: 400 } as const;
		}

		// Validate name length
		if (name.length < 2 || name.length > 30) {
			return { error: 'Name must be between 2 and 30 characters', status: 400 } as const;
		}

		// Validate email format
		if (!isValidEmail(email)) {
			return { error: 'Invalid email format', status: 400 } as const;
		}

		// Validate email length (matches DB constraint)
		if (email.length > 60) {
			return { error: 'Email must not exceed 60 characters', status: 400 } as const;
		}

		// Validate password strength
		if (!isValidPassword(password)) {
			return {
				error:
					'Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, and one number',
				status: 400
			} as const;
		}

		requireSessionSecret();

		// Check if user already exists
		const existingUser = await users.findByEmail(email);
		if (existingUser) {
			return { error: 'Email already registered', status: 409 } as const;
		}

		// Hash password
		const hashedPassword = await bcrypt.hash(password, 10);

		// Create user
		const user = await users.create({
			name,
			email,
			password: hashedPassword,
			subscription: false
		});

		createSession(user.user_id, cookies);

		// Keep authentication and authorization fields out of the public profile.
		const { password: _, user_id: __, session_version: ___, is_admin: ____, ...userResponse } = user;

		return { user: userResponse, status: 201 } as const;
	} catch (err) {
		console.error('Registration error:', err);
		return { error: 'Unable to create account. Please try again.', status: 500 } as const;
	}
}

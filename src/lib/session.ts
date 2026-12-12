import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getIronSession, SessionOptions } from 'iron-session';

export interface SessionUser {
  userId: number;
  fullName: string;
  email: string;
}

export interface SessionData {
  user?: SessionUser;
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('SESSION_SECRET must be set and at least 32 characters long.');
  }
  return secret;
}

export function getSessionOptions(): SessionOptions {
  return {
    cookieName: 'scopeguard_session',
    password: getSessionSecret(),
    cookieOptions: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    },
  };
}

export async function getSession() {
  const cookieStore = await cookies();
  return getIronSession<SessionData>(cookieStore, getSessionOptions());
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await getSession();
  return session.user ?? null;
}

export async function requireApiUser(): Promise<
  { user: SessionUser; error?: never } | { user?: never; error: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      error: NextResponse.json({ error: 'Authentication required.' }, { status: 401 }),
    };
  }
  return { user };
}

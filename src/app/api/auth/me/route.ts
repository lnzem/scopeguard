import { NextResponse } from 'next/server';
import { requireApiUser } from '@/lib/session';

export async function GET() {
  const auth = await requireApiUser();
  if (auth.error) return auth.error;
  return NextResponse.json({ user: auth.user });
}

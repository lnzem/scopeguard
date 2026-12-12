import bcrypt from 'bcryptjs';
import { RowDataPacket } from 'mysql2/promise';
import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getSession } from '@/lib/session';

interface UserRow extends RowDataPacket {
  UserID: number;
  FullName: string;
  Email: string;
  PasswordHash: string;
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    const rows = await query<UserRow[]>(
      'SELECT UserID, FullName, Email, PasswordHash FROM Users WHERE Email = ? LIMIT 1',
      [email]
    );

    const row = rows[0];
    if (!row || !(await bcrypt.compare(password, row.PasswordHash))) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const user = {
      userId: row.UserID,
      fullName: row.FullName,
      email: row.Email,
    };

    const session = await getSession();
    session.user = user;
    await session.save();

    return NextResponse.json({ user });
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Failed to sign in.' }, { status: 500 });
  }
}

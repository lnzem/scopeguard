import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { execute } from '@/lib/db';
import { getSession } from '@/lib/session';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!fullName || !email || password.length < 6) {
      return NextResponse.json(
        { error: 'Full name, valid email, and password (6+ chars) are required.' },
        { status: 400 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await execute(
      'INSERT INTO Users (FullName, Email, PasswordHash) VALUES (?, ?, ?)',
      [fullName, email, passwordHash]
    );

    const user = {
      userId: result.insertId,
      fullName,
      email,
    };

    const session = await getSession();
    session.user = user;
    await session.save();

    return NextResponse.json({ user }, { status: 201 });
  } catch (err: unknown) {
    const mysqlErr = err as { code?: string };
    if (mysqlErr?.code === 'ER_DUP_ENTRY') {
      return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
    }
    console.error('Register error:', err);
    return NextResponse.json({ error: 'Failed to register user.' }, { status: 500 });
  }
}

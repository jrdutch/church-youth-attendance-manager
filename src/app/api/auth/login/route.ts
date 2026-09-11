import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getUserByEmail, addAuditLog, recordUserLogin } from '@/lib/db';
import { createSession, setSessionCookie } from '@/lib/auth';
import { checkLoginAllowed, recordLoginFailure, recordLoginSuccess, clientIp } from '@/lib/ratelimit';

// Constant work factor even for unknown emails, so response timing
// doesn't reveal whether an account exists
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer', 10);

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password required' }, { status: 400 });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const ip = clientIp(req.headers);

    // Rate limiting / lockout
    const limit = checkLoginAllowed(normalizedEmail, ip);
    if (limit.blocked) {
      return NextResponse.json(
        { error: `Too many failed attempts. Try again in ${limit.retryAfterMin} minute${limit.retryAfterMin !== 1 ? 's' : ''}.` },
        { status: 429 }
      );
    }

    const user = getUserByEmail(normalizedEmail);
    let passwordOk = false;
    if (user) {
      passwordOk = bcrypt.compareSync(password, user.password_hash);
    } else {
      bcrypt.compareSync(password, DUMMY_HASH); // burn the same time
    }

    if (!user || !passwordOk) {
      recordLoginFailure(normalizedEmail, ip);
      addAuditLog(null, normalizedEmail, 'login_failed', 'auth', undefined, `Failed login from ${ip}`);
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    recordLoginSuccess(normalizedEmail);
    recordUserLogin(user.id);

    const mustChange = user.must_change_password === 1;
    const token = await createSession({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      ...(mustChange ? { mustChangePassword: true } : {}),
    });

    const res = NextResponse.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      must_change_password: mustChange,
    });
    res.cookies.set(setSessionCookie(token));
    return res;
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { createSession, destroySession, getSessionUser, issueOtp, rateLimit, verifyOtp } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { notify } from '@/lib/notify';
import { EMAIL_REGEX, INDIAN_PHONE_REGEX } from '@/lib/constants';

// ============================================================
// Auth API — signup (with OTP), login (with optional 2FA),
// logout, session introspection.
// ============================================================

export const runtime = 'nodejs';

const ALLOWED_SIGNUP_ROLES = ['CUSTOMER', 'ORGANIZER', 'PROMOTER'];

async function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

export async function GET(_req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  if (action !== 'me') return json({ error: 'not found' }, 404);
  const session = await getSessionUser();
  if (!session) return json({ user: null });
  return json({
    user: {
      uid: session.uid,
      name: session.user.name,
      email: session.user.email,
      role: session.role,
      orgName: session.user.company?.name ?? session.user.memberships?.[0]?.company?.name ?? null,
      promoterStatus: session.user.promoter?.status ?? null,
    },
  });
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  const ip = req.headers.get('x-forwarded-for') ?? 'local';

  switch (action) {
    case 'signup': {
      if (!rateLimit(`signup:${ip}`, 8)) return json({ error: 'Too many attempts. Try again in a minute.' }, 429);
      const body = await req.json().catch(() => null);
      const name = String(body?.name ?? '').trim();
      const email = String(body?.email ?? '').trim().toLowerCase();
      const phone = String(body?.phone ?? '').trim();
      const password = String(body?.password ?? '');
      const role = String(body?.role ?? 'CUSTOMER').toUpperCase();

      const errors: Record<string, string> = {};
      if (name.length < 2) errors.name = 'Enter your full name.';
      if (!EMAIL_REGEX.test(email)) errors.email = 'Enter a valid email address.';
      if (phone && !INDIAN_PHONE_REGEX.test(phone)) errors.phone = 'Enter a valid Indian mobile number (e.g. +91 98765 43210).';
      if (password.length < 8) errors.password = 'Minimum 8 characters.';
      if (!ALLOWED_SIGNUP_ROLES.includes(role)) errors.role = 'Invalid account type.';
      if (Object.keys(errors).length) return json({ error: 'Validation failed', fields: errors }, 422);

      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) return json({ error: 'An account with this email already exists. Try logging in.' }, 409);

      const passwordHash = bcrypt.hashSync(password, 10);
      const user = await prisma.user.create({
        data: { name, email, phone: phone || null, passwordHash, role: role as never, verifiedAt: null },
      });

      // OTP flow — in demo mode the code is returned to the UI (sandbox);
      // in production wire SMS/email providers in lib/notify.
      const { code, demo } = issueOtp(`signup:${email}`);
      await audit(user.id, 'ACCOUNT_CREATED', 'User', user.id, { role });
      return json({ ok: true, demoOtp: demo ? code : undefined, key: `signup:${email}`, email });
    }

    case 'otp': {
      const body = await req.json().catch(() => null);
      const key = String(body?.key ?? '');
      const code = String(body?.code ?? '');
      const email = String(body?.email ?? '').trim().toLowerCase();
      const purpose = String(body?.purpose ?? 'signup');
      const actualKey = purpose === 'login' && !key ? `login:${email}` : key;
      if (!verifyOtp(actualKey, code)) return json({ error: 'Invalid or expired code. Request a new one.' }, 400);

      if (purpose === 'signup') {
        await prisma.user.update({ where: { email }, data: { verifiedAt: new Date() } });
        await notify({
          userId: (await prisma.user.findUnique({ where: { email } }))!.id,
          type: 'SYSTEM',
          title: 'Account verified',
          body: 'Welcome to gatezero. Your account is verified.',
        });
        return json({ ok: true });
      }
      // login 2FA purpose
      return json({ ok: true });
    }

    case 'login': {
      if (!rateLimit(`login:${ip}`, 15)) return json({ error: 'Too many attempts. Try again in a minute.' }, 429);
      const body = await req.json().catch(() => null);
      const email = String(body?.email ?? '').trim().toLowerCase();
      const password = String(body?.password ?? '');
      const otp = String(body?.otp ?? '').trim();

      if (!EMAIL_REGEX.test(email) || !password) return json({ error: 'Enter your email and password.' }, 422);

      const user = await prisma.user.findUnique({ where: { email } });
      if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
        return json({ error: 'Invalid email or password.' }, 401);
      }
      if (user.status === 'SUSPENDED') return json({ error: 'This account has been suspended. Contact support.' }, 403);
      if (user.verifiedAt == null) {
        const { code, demo } = issueOtp(`signup:${email}`);
        return json({ needsOtp: true, demoOtp: demo ? code : undefined, key: `signup:${email}`, email });
      }
      // 2FA step for organizers/admins/promoters who enabled it
      if (user.twoFactor) {
        if (!otp) {
          const { code, demo } = issueOtp(`login:${email}`);
          return json({ needsOtp: true, demoOtp: demo ? code : undefined, key: `login:${email}`, email });
        }
        if (!verifyOtp(`login:${email}`, otp)) return json({ error: 'Invalid 2FA code.' }, 400);
      }

      await createSession({ uid: user.id, role: user.role, name: user.name, email: user.email });
      await audit(user.id, 'LOGIN', 'User', user.id);
      return json({ ok: true, role: user.role });
    }

    case 'logout':
      await destroySession();
      return json({ ok: true });

    default:
      return json({ error: 'not found' }, 404);
  }
}

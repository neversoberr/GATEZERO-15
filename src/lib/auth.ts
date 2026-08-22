import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import { prisma } from './prisma';
import { Role } from '@/generated/prisma/client';

const SESSION_COOKIE = 'gz_session';
const secret = () => new TextEncoder().encode(process.env.SESSION_SECRET ?? 'dev-secret');

export type SessionPayload = {
  uid: string;
  role: Role;
  name: string;
  email: string;
};

// ---------- session ----------

export async function createSession(payload: SessionPayload): Promise<void> {
  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(secret());
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function readSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (typeof payload.uid !== 'string' || typeof payload.role !== 'string') return null;
    return { uid: payload.uid, role: payload.role as Role, name: String(payload.name ?? ''), email: String(payload.email ?? '') };
  } catch {
    return null;
  }
}

/** Session + fresh user row (status/role enforced). Returns null when logged out or suspended. */
export async function getSessionUser() {
  const session = await readSession();
  if (!session) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.uid },
    include: {
      organizerProfile: true,
      promoter: true,
      memberships: { include: { company: true } },
      company: true,
    },
  });
  if (!user || user.status === 'SUSPENDED') return null;
  return { ...session, user };
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;

// ---------- OTP (in-memory store; swap for SMS provider in production) ----------

const otpStore = new Map<string, { code: string; expiresAt: number; attempts: number }>();

export function issueOtp(key: string): { code: string; demo: boolean } {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  otpStore.set(key, { code, expiresAt: Date.now() + 10 * 60_000, attempts: 0 });
  return { code, demo: process.env.DEMO_MODE !== 'false' };
}

export function verifyOtp(key: string, code: string): boolean {
  const entry = otpStore.get(key);
  if (!entry) return false;
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(key);
    return false;
  }
  if (entry.attempts >= 5) {
    otpStore.delete(key);
    return false;
  }
  entry.attempts += 1;
  if (entry.code !== code.trim()) return false;
  otpStore.delete(key);
  return true;
}

// ---------- naive in-memory rate limiter (per-key sliding window) ----------

const rateStore = new Map<string, number[]>();

export function rateLimit(key: string, limit = 10, windowMs = 60_000): boolean {
  const now = Date.now();
  const hits = (rateStore.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    rateStore.set(key, hits);
    return false;
  }
  hits.push(now);
  rateStore.set(key, hits);
  return true;
}

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { EMAIL_REGEX } from '@/lib/constants';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? '').trim().toLowerCase();
  if (!EMAIL_REGEX.test(email)) return NextResponse.json({ error: 'Valid email required.' }, { status: 422 });
  await prisma.newsletterSub.upsert({
    where: { email },
    update: {},
    create: { email, city: String(body?.city ?? '') || null },
  });
  return NextResponse.json({ ok: true });
}

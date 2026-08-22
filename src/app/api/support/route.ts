import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { makeSupportNo } from '@/lib/utils';
import { EMAIL_REGEX } from '@/lib/constants';

// Public support intake (guests + logged-in users).
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? '').trim().toLowerCase();
  const subject = String(body?.subject ?? '').trim();
  const detail = String(body?.body ?? '').trim();
  const category = String(body?.category ?? 'GENERAL');
  const name = String(body?.name ?? '').trim();

  if (!EMAIL_REGEX.test(email)) return NextResponse.json({ error: 'Valid email required.' }, { status: 422 });
  if (!subject || !detail) return NextResponse.json({ error: 'Subject and message required.' }, { status: 422 });

  const ticket = await prisma.supportTicket.create({
    data: {
      ticketNo: makeSupportNo(),
      email,
      subject: name ? `[${name}] ${subject}` : subject,
      body: detail,
      category: category as never,
      status: 'OPEN',
      priority: 'NORMAL',
      companyId: String(body?.companyId ?? '') || null,
    },
  });
  return NextResponse.json({ ok: true, ticketNo: ticket.ticketNo });
}

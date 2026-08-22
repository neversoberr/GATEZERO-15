import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { formatMoney } from '@/lib/utils';

// Validate a promo/affiliate code against an event cart and return the discount.
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const code = String(body?.code ?? '').trim().toUpperCase();
  const eventId = String(body?.eventId ?? '');
  const subtotal = Number(body?.subtotal ?? 0) || 0;

  if (!code) return NextResponse.json({ error: 'Enter a code.' }, { status: 422 });
  const promo = await prisma.promoCode.findUnique({ where: { code } });
  if (!promo) return NextResponse.json({ error: 'This code does not exist.' }, { status: 404 });
  if (!promo.active) return NextResponse.json({ error: 'This code is no longer active.' }, { status: 422 });
  if (promo.expiresAt && promo.expiresAt < new Date()) return NextResponse.json({ error: 'This code has expired.' }, { status: 422 });
  if (promo.maxUses != null && promo.usedCount >= promo.maxUses) return NextResponse.json({ error: 'This code has reached its usage limit.' }, { status: 422 });
  if (promo.scope === 'EVENT' && promo.eventId !== eventId) return NextResponse.json({ error: 'This code is not valid for this event.' }, { status: 422 });
  if (promo.minOrder > 0 && subtotal < promo.minOrder) {
    return NextResponse.json({ error: `This code needs a minimum order of ${formatMoney(promo.minOrder)}.` }, { status: 422 });
  }

  let discount = promo.type === 'PERCENT' ? Math.floor((subtotal * promo.value) / 100) : Math.min(subtotal, promo.value);
  if (promo.maxDiscount != null) discount = Math.min(discount, promo.maxDiscount);

  return NextResponse.json({
    ok: true,
    discount,
    message: promo.type === 'PERCENT' ? `${promo.value}% off applied (${formatMoney(discount)}).` : `${formatMoney(discount)} off applied.`,
  });
}

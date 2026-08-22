import { prisma } from './prisma';

// ============================================================
// Fee & tax engine. All amounts are integer paise.
// Admin can tune rates live from the admin panel (Settings table).
// ============================================================

export type FeeConfig = {
  platformFeePct: number; // % of ticket subtotal
  paymentFeePct: number; // % of payable amount
  gstPct: number; // % applied on fees (Indian GST)
  minimumFee: number; // paise floor for platform fee
};

const DEFAULTS: FeeConfig = {
  platformFeePct: 5,
  paymentFeePct: 2,
  gstPct: 18,
  minimumFee: 2000, // ₹20
};

let cached: FeeConfig | null = null;
let cachedAt = 0;

export async function getFeeConfig(): Promise<FeeConfig> {
  if (cached && Date.now() - cachedAt < 30_000) return cached;
  let next: FeeConfig = DEFAULTS;
  try {
    const raw = await prisma.setting.findUnique({ where: { key: 'fees' } });
    if (raw) next = { ...DEFAULTS, ...JSON.parse(raw.value) };
  } catch {
    next = DEFAULTS;
  }
  cached = next;
  cachedAt = Date.now();
  return cached;
}

export function roundPaise(n: number): number {
  return Math.round(n);
}

export type PriceBreakdown = {
  subtotal: number;
  discount: number;
  platformFee: number;
  paymentFee: number;
  gst: number;
  total: number;
};

/** Compute the full price breakdown for a cart. The minimum platform fee applies to INR only. */
export function computeBreakdown(
  subtotal: number,
  discount: number,
  cfg: FeeConfig,
  currency: string = 'INR',
): PriceBreakdown {
  const afterDiscount = Math.max(0, subtotal - discount);
  const pctFee = roundPaise((afterDiscount * cfg.platformFeePct) / 100);
  const platformFee = currency === 'INR' ? Math.max(cfg.minimumFee, pctFee) : pctFee;
  const paymentFee = roundPaise((afterDiscount * cfg.paymentFeePct) / 100);
  // GST applies on fees for Indian transactions; other markets can map their own tax in Settings.
  const gst = currency === 'INR' ? roundPaise(((platformFee + paymentFee) * cfg.gstPct) / 100) : 0;
  const total = afterDiscount + platformFee + paymentFee + gst;
  return { subtotal, discount, platformFee, paymentFee, gst, total };
}

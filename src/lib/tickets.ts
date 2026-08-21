import { createHmac, timingSafeEqual } from 'crypto';
import QRCode from 'qrcode';

// ============================================================
// QR ticket signing — every QR payload is HMAC-signed with
// TICKET_SECRET so forged tickets fail check-in verification.
// ============================================================

const ticketSecret = () => process.env.TICKET_SECRET ?? 'dev-ticket-secret';

export function signTicketToken(ticketId: string): string {
  const payload = Buffer.from(ticketId).toString('base64url');
  const sig = createHmac('sha256', ticketSecret()).update(payload).digest('base64url');
  return `GZ1.${payload}.${sig}`;
}

export function verifyTicketToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'GZ1') return null;
  const [, payload, sig] = parts;
  const expected = createHmac('sha256', ticketSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    return Buffer.from(payload, 'base64url').toString('utf8');
  } catch {
    return null;
  }
}

/** Render a QR code to a data URL (SVG) for the ticket display. */
export async function renderQr(token: string, size = 320): Promise<string> {
  return QRCode.toDataURL(token, {
    errorCorrectionLevel: 'M',
    width: size,
    margin: 1,
    color: { dark: '#33ff00', light: '#0a0a0a' },
  });
}

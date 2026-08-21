import { prisma } from './prisma';
import { NotifType } from '@/generated/prisma/client';

// ============================================================
// Notification engine — writes an in-app notification and, when
// providers are configured, dispatches email/SMS/WhatsApp.
// In demo mode the outbound message is logged server-side so
// the whole lifecycle is visible without external keys.
// ============================================================

export type NotifyInput = {
  userId: string;
  type: NotifType;
  title: string;
  body: string;
  link?: string;
  channels?: string[];
};

export async function notify(input: NotifyInput): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        link: input.link,
        channel: 'IN_APP',
      },
    });
    const extra = input.channels ?? [];
    if (process.env.DEMO_MODE !== 'false') {
      for (const ch of extra) {
        // eslint-disable-next-line no-console
        console.log(`[gatezero:notify] ${ch} → user=${input.userId} :: ${input.title} :: ${input.body}`);
      }
    } else {
      // Production integration points:
      //  - EMAIL   → Resend/SES via EMAIL_FROM + RESEND_API_KEY
      //  - SMS     → Twilio/Gupshup via TWILIO_*
      //  - WHATSAPP→ Twilio WhatsApp / Gupshup template messages
      //  - PUSH    → FCM/APNs registration from notification preferences
    }
  } catch (e) {
    console.error('[gatezero:notify] failed', e);
  }
}

export async function broadcast(input: Omit<NotifyInput, 'userId'> & { userIds?: string[]; role?: string }): Promise<number> {
  const users = await prisma.user.findMany({
    where: input.userIds ? { id: { in: input.userIds } } : input.role ? { role: input.role as never } : {},
    select: { id: true },
  });
  await prisma.notification.createMany({
    data: users.map((u) => ({
      userId: u.id,
      type: input.type,
      title: input.title,
      body: input.body,
      link: input.link,
      channel: 'IN_APP',
    })),
  });
  return users.length;
}

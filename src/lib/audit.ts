import { prisma } from './prisma';

// Append an entry to the immutable audit trail. Fire-and-forget.
export async function audit(
  actorId: string | null,
  action: string,
  targetType: string,
  targetId?: string | null,
  meta?: Record<string, unknown>,
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId,
        action,
        targetType,
        targetId: targetId ?? null,
        meta: JSON.stringify(meta ?? {}),
      },
    });
  } catch (e) {
    console.error('[gatezero:audit] failed', e);
  }
}

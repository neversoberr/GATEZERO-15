import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Window } from '@/components/ui/Window';

export const metadata: Metadata = { title: 'Policies' };

const PAGES: Record<string, { title: string; sections: { h: string; body: string[] }[] }> = {
  terms: {
    title: 'TERMS OF SERVICE',
    sections: [
      { h: '1. THE PLATFORM', body: ['gatezero ("the platform") is a marketplace connecting event organizers with attendees. We are not the organizer of any event unless stated otherwise; the organizer is solely responsible for the event experience, content and compliance with applicable law.'] },
      { h: '2. ACCOUNTS & ELIGIBILITY', body: ['You must be at least 18 to open an account. You are responsible for safeguarding your credentials and for all activity under your account. OTP verification may be required for registration and sensitive actions.'] },
      { h: '3. TICKETS & ORDERS', body: ['Tickets are delivered as signed QR codes. Each QR admits one person once. Reselling above face value is prohibited. Duplicate or forged tickets are rejected at the gate. Organizers may set per-event age limits, entry policies and dress codes that apply at entry.'] },
      { h: '4. FEES & PAYMENTS', body: ['Prices include organizer-set ticket prices plus platform fees, payment processing fees and applicable GST, shown transparently at checkout. We never store raw card details. Payments are processed through licensed payment gateways (sandbox mode in this demo).'] },
      { h: '5. REFUNDS', body: ['Refunds follow each event\'s published policy. Cancelled events are refunded 100%, including fees, automatically. Refund requests are decided by the organizer under their policy; platform support can escalate disputes.'] },
      { h: '6. PROHIBITED CONTENT', body: ['Organizers may not list unlawful events, fraudulent or misleading listings, or content violating our community guidelines. The platform may remove listings, suspend accounts and report unlawful activity to authorities.'] },
      { h: '7. LIABILITY', body: ['To the maximum extent permitted by law, the platform\'s aggregate liability is limited to the fees paid by you in the 12 months preceding the claim. Nothing limits liability for fraud or for anything that cannot be limited by law.'] },
    ],
  },
  privacy: {
    title: 'PRIVACY POLICY',
    sections: [
      { h: '1. DATA WE COLLECT', body: ['Account data (name, email, phone), order data (tickets, attendee details), device data (IP, browser) and usage data (pages viewed, saves, follows). Attendee answers to organizer questions are shared only with that event\'s organizer.'] },
      { h: '2. WHY WE COLLECT IT', body: ['To deliver tickets, prevent fraud, operate check-in, process refunds and settlements, and — only with your consent — send marketing. We process payments but never store card numbers.'] },
      { h: '3. SHARING', body: ['With organizers (attendee lists for their own events), payment processors, and where required by law. We never sell personal data.'] },
      { h: '4. RETENTION & DELETION', body: ['Order and financial records are retained as required by tax law. You can delete your account anytime from Settings; your orders are anonymized for the organizer\'s records.'] },
      { h: '5. YOUR RIGHTS', body: ['Access, correction, export and deletion of your data, plus control of notification preferences. Write to the support email in the footer for any request.'] },
    ],
  },
  'refund-policy': {
    title: 'REFUND POLICY',
    sections: [
      { h: 'DEFAULT RULES', body: ['Refundable up to 72 hours before the event, minus platform and payment fees, unless the organizer\'s event policy says otherwise (always shown on the event page).'] },
      { h: 'CANCELLED EVENTS', body: ['100% refund including all fees, automatically, within 5-7 business days. You are notified by email and in-app.'] },
      { h: 'RESCHEDULED EVENTS', body: ['Tickets remain valid for the new date. A 7-day refund window opens from the reschedule announcement.'] },
      { h: 'PARTIAL REFUNDS', body: ['Organizers may issue partial refunds for tier-specific issues. Chargebacks are tracked and may limit your ability to transact.'] },
      { h: 'NON-REFUNDABLE ITEMS', body: ['Some tiers are marked non-refundable (e.g., donations, add-ons). These are labelled at checkout.'] },
    ],
  },
  safety: {
    title: 'TRUST & SAFETY',
    sections: [
      { h: 'ORGANIZER VERIFICATION', body: ['Every organizer passes KYC checks — PAN, GST and bank verification — before publishing. Verified organizers carry the [✓] badge.'] },
      { h: 'EVENT MODERATION', body: ['Human moderators review listings. Suspicious events are rejected or removed; users can report any event or organizer.'] },
      { h: 'PAYMENT SECURITY', body: ['Payments run through licensed gateways with bank-grade encryption. We monitor for fraud and rate-limit sensitive endpoints.'] },
      { h: 'AT EVENTS', body: ['Venue staff and gatezero check-in staff are trained on harassment response. Zero tolerance for violence, harassment or discrimination.'] },
      { h: 'REPORTING', body: ['Use the [REPORT] button on any event or organizer page, or write to support. Every report is reviewed by a human.'] },
    ],
  },
  community: {
    title: 'COMMUNITY GUIDELINES',
    sections: [
      { h: 'BE REAL', body: ['List real events with accurate details. No fake scarcity, no bait pricing, no stolen artwork.'] },
      { h: 'BE SAFE', body: ['Events must meet venue capacity, fire-safety and licensing requirements. Age restrictions are enforced at the gate.'] },
      { h: 'BE FAIR', body: ['Honor your published refund policy. Communicate changes through the platform. Pay your affiliates.'] },
      { h: 'BE KIND', body: ['No harassment, hate or discrimination — in listings, in messaging or at the event. Violations lead to suspension.'] },
    ],
  },
};

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = PAGES[slug];
  if (!page) notFound();
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Window title={page.title} statusTone="dim" status="POLICY">
        <div className="grid gap-6">
          {page.sections.map((s) => (
            <section key={s.h}>
              <h2 className="mb-2 text-sm font-black uppercase text-amber">{s.h}</h2>
              {s.body.map((p, i) => (
                <p key={i} className="mb-2 text-sm leading-relaxed text-fgdim">{p}</p>
              ))}
            </section>
          ))}
        </div>
        <p className="mt-6 border-t border-dashed border-muted pt-3 text-[10px] text-muted">last updated: aug 2026 · questions → support@gatezero.dev</p>
      </Window>
    </div>
  );
}

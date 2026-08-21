/* eslint-disable no-console */
// ============================================================
// [gatezero] seed — realistic demo catalogue, orders, tickets,
// payouts and audit trails so every dashboard can be demoed.
// Run: npm run db:reset  (pushes schema + reseeds)
// ============================================================
import { PrismaClient, Prisma, Role, EventFormat, EventStatus, VenueType, TicketKind, OrderStatus, PaymentMethod, TrackKind, SettlementStatus } from '../src/generated/prisma/client';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import bcrypt from 'bcryptjs';
import { addDays, addHours, subDays } from 'date-fns';
import { signTicketToken } from '../src/lib/tickets';
import { computeBreakdown } from '../src/lib/fees';
import { seededRandom } from '../src/lib/utils';

const prisma = new PrismaClient({
  adapter: new PrismaLibSql({ url: process.env.DATABASE_URL ?? 'file:./prisma/dev.db' }),
});

const PASSWORD = 'gatezero123';
const passwordHash = bcrypt.hashSync(PASSWORD, 10);
const rand = seededRandom('gatezero-demo-seed-v1');
const pick = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];
const pickN = <T,>(arr: T[], n: number): T[] => {
  const copy = [...arr];
  const out: T[] = [];
  while (out.length < n && copy.length) out.push(copy.splice(Math.floor(rand() * copy.length), 1)[0]);
  return out;
};
const ri = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;

const TZ_OFFSET_MS = 5.5 * 3600 * 1000; // Asia/Kolkata = UTC+05:30

/** Build a Date whose Asia/Kolkata wall-clock reads y-m-d h:m. */
function istDate(y: number, m: number, d: number, h = 0, min = 0): Date {
  return new Date(Date.UTC(y, m, d, h, min) - TZ_OFFSET_MS);
}

// ---------- reference data ----------

const BUYER_NAMES = [
  'Aarav Sharma', 'Diya Patel', 'Vivaan Gupta', 'Ananya Iyer', 'Arjun Nair', 'Ishita Bose',
  'Rohan Desai', 'Meera Krishnan', 'Aditya Kulkarni', 'Sara Ali', 'Kunal Mehta', 'Tara Menon',
  'Nikhil Reddy', 'Pooja Hegde', 'Sameer Khan', 'Riya Chopra', 'Dev Malhotra', 'Zoya Sheikh',
  'Kabir Anand', 'Naina Joshi', 'Vikram Rathore', 'Lakshmi Nair', 'Farhan Qureshi', 'Aisha Kapoor',
];

function buyerEmail(name: string): string {
  return name.toLowerCase().replace(/[^a-z]+/g, '.') + '@example.com';
}

type TierSeed = {
  name: string;
  kind: string;
  price: number; // rupees
  currency?: string;
  quantity: number;
  remaining?: number;
  minOrder?: number;
  maxOrder?: number;
  perUserLimit?: number;
  visible?: boolean;
  accessCode?: string;
  hiddenLink?: boolean;
  refundable?: boolean;
  addon?: boolean;
  description?: string;
  sortOrder?: number;
};

type EventSeed = {
  slug: string;
  title: string;
  category: string;
  summary: string;
  description: string;
  city: string;
  venueName: string;
  venueAddress: string;
  venueLat: number;
  venueLng: number;
  format?: 'PHYSICAL' | 'ONLINE' | 'HYBRID';
  venueType?: 'INDOOR' | 'OUTDOOR';
  minAge?: number;
  startAt: Date;
  endAt: Date;
  doorsAt?: Date;
  dressCode?: string;
  entryPolicy?: string;
  phonePolicy?: string;
  safety?: string;
  lineup?: { name: string; role: string }[];
  schedule?: { time: string; label: string }[];
  faqs?: { q: string; a: string }[];
  customFields?: Record<string, unknown>[];
  consentFields?: Record<string, unknown>[];
  tags?: string[];
  featured?: boolean;
  featuredCity?: string;
  status?: 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED';
  published?: boolean;
  secretLocation?: boolean;
  views?: number;
  checkoutStarts?: number;
  checkoutCompletes?: number;
  tiers: TierSeed[];
};

const REFUND_POLICY = 'Tickets are refundable up to 72 hours before the event starts, minus processing fees. In case of event cancellation by the organizer, 100% of the ticket value including fees is refunded automatically within 5-7 business days. Rescheduled events: your tickets remain valid for the new date; a refund window opens for 7 days after the reschedule announcement.';
const ENTRY_POLICY = 'Carry a valid government photo ID matching the name on your ticket. Entry is subject to venue security checks. Re-entry rules vary by venue. Management reserves the right of admission.';
const PHONE_POLICY = 'Personal photography is allowed unless stated otherwise. Professional cameras and flash are not permitted. Some shows are phone-free — the venue will provide lockable pouches.';
const SAFETY = 'The venue has trained security staff, medical assistance on site, and zero tolerance for harassment. Report any incident to the safety desk or any staff member wearing a gatezero badge.';

const COMMON_FAQS = [
  { q: 'How do I receive my tickets?', a: 'Instantly after payment — your QR ticket appears on the confirmation screen and is emailed to you. Show the QR at the venue entrance.' },
  { q: 'Can I transfer my ticket to a friend?', a: 'Yes, if the organizer permits transfers. Open the ticket in your account and use the Transfer option. The original QR is invalidated once transferred.' },
  { q: 'Is there parking at the venue?', a: 'Limited parking is available near the venue. We recommend public transport or ride-sharing for events in busy areas.' },
  { q: 'What happens if the event is cancelled?', a: 'You receive a full automatic refund, including all fees, within 5-7 business days. You will be notified by email and SMS.' },
];

function faqs(extra: { q: string; a: string }[] = []) {
  return [...COMMON_FAQS.slice(0, 2), ...extra, COMMON_FAQS[2], COMMON_FAQS[3]];
}

// ---------- events ----------

const EVENTS: EventSeed[] = [
  {
    slug: 'subzero-warehouse-techno',
    title: 'SUBZERO // Warehouse Techno',
    category: 'underground',
    summary: 'Six hours of raw, warehouse-grade techno with an international headline act and a Funktion-One wall of sound.',
    description:
      'SubZero Collective returns with its flagship warehouse session. A raw Lower Parel mill converted into a concrete cathedral of sound: four international acts, zero phones on the dancefloor, one Funktion-One sound system tuned by engineers who treat bass as a science.\n\nExpect strobe, smoke, and a no-frills rave philosophy. Water stations are free all night. Harm-reduction support on site. This is not a club night — it is a pilgrimage for the underground.\n\nThe lineup will be announced in waves; the headline act is embargoed until doors.',
    city: 'mumbai', venueName: 'The Underground Vault', venueAddress: 'Unit 7, Kamala Mills Compound, Lower Parel, Mumbai',
    venueLat: 19.0178, venueLng: 72.833, minAge: 21,
    startAt: istDate(2026, 7, 29, 21), endAt: istDate(2026, 7, 30, 4), doorsAt: istDate(2026, 7, 29, 20, 30),
    dressCode: 'All black encouraged. No corporate logos on the dancefloor (house joke, mostly).', featured: true, featuredCity: 'mumbai',
    lineup: [
      { name: 'MARROW (DE)', role: 'Headliner — 01:30' }, { name: 'SINEW', role: 'Live set — 00:00' },
      { name: 'BASSWEIGHT B2B NULL', role: '23:00' }, { name: 'DJ VIRA', role: 'Warm-up — 21:30' },
    ],
    schedule: [
      { time: '20:30', label: 'Doors open' }, { time: '21:30', label: 'DJ VIRA' }, { time: '23:00', label: 'BASSWEIGHT B2B NULL' },
      { time: '00:00', label: 'SINEW live' }, { time: '01:30', label: 'MARROW (DE)' }, { time: '04:00', label: 'Doors close' },
    ],
    customFields: [{ key: 'rave_experience', label: 'How many warehouse parties have you attended?', type: 'SELECT', required: false, options: ['First time', '1-5', '5-10', 'Veteran'] }],
    consentFields: [{ key: 'harm_reduction', label: 'I understand this event uses strobes and heavy sound; I attend at my own risk.', required: true }],
    tags: ['techno', 'warehouse', 'rave', 'headline', 'no-phone-dancefloor'],
    views: 12840, checkoutStarts: 940, checkoutCompletes: 412,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Early Bird', kind: 'EARLYBIRD', price: 699, quantity: 200, remaining: 0, description: 'First release — gone in 48 hours.', sortOrder: 0 },
      { name: 'Phase 1', kind: 'PHASE1', price: 899, quantity: 300, remaining: 87, sortOrder: 1 },
      { name: 'Phase 2', kind: 'PHASE2', price: 1299, quantity: 150, remaining: 150, sortOrder: 2 },
      { name: 'VIP Mezzanine', kind: 'VIP', price: 2499, quantity: 50, remaining: 12, description: 'Elevated deck, dedicated bar, fast-track entry.', sortOrder: 3 },
    ],
  },
  {
    slug: 'echoes-festival-goa',
    title: 'ECHOES FESTIVAL 2026',
    category: 'festivals',
    summary: 'Three days on a Vagator hilltop — 40+ artists across techno, house and live electronica, sunrise sets and beach after-parties.',
    description:
      'The definitive Indian electronic festival returns to Vagator. Three stages cut into the hill, a lineup spanning the deepest techno to sun-kissed house, and the famous sunrise closing set that has become folklore.\n\nECHOES is built as a full-stay experience: camping, food village, wellness tent, and after-parties that roll until the sea turns gold. Weekend passes include all days; day passes are released closer to the event.',
    city: 'goa', venueName: 'Vagator Hilltop', venueAddress: 'Hilltop Grounds, Vagator, Goa',
    venueLat: 15.6021, venueLng: 73.7338, minAge: 18, venueType: 'OUTDOOR', featured: true,
    startAt: istDate(2026, 10, 6, 16), endAt: istDate(2026, 10, 9, 6), doorsAt: istDate(2026, 10, 6, 15),
    dressCode: 'Festival wear — glitter is compostable, please.', tags: ['festival', 'goa', 'electronic', 'camping', 'sunrise'],
    lineup: [
      { name: 'FJAAK (LIVE)', role: 'Day 2 headliner' }, { name: 'SAMA ABDULHADI', role: 'Day 1 headliner' },
      { name: 'BLONDEWEARINGBLACK', role: 'Sunrise set' }, { name: 'OX7GEN', role: 'Live modular' },
    ],
    schedule: [
      { time: 'DAY 1', label: 'Beach stage opens 16:00 — Sama Abdulhadi closes' },
      { time: 'DAY 2', label: 'Main stage 14:00 — FJAAK headline' },
      { time: 'DAY 3', label: 'Sunrise set 05:00 — closing ceremony 08:00' },
    ],
    customFields: [{ key: 'camping', label: 'Do you need camping accommodation?', type: 'SELECT', required: false, options: ['Yes, tent for 2', 'Yes, bring my own', 'No, staying nearby'] }],
    views: 31020, checkoutStarts: 2340, checkoutCompletes: 1180,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Early Bird Weekend', kind: 'EARLYBIRD', price: 2499, quantity: 400, remaining: 0, sortOrder: 0 },
      { name: 'Phase 1 Weekend', kind: 'PHASE1', price: 3499, quantity: 600, remaining: 211, sortOrder: 1 },
      { name: 'Phase 2 Weekend', kind: 'PHASE2', price: 4499, quantity: 600, remaining: 600, sortOrder: 2 },
      { name: 'Weekend VIP', kind: 'VIP', price: 8999, quantity: 100, remaining: 46, sortOrder: 3 },
      { name: 'Day Pass (any day)', kind: 'DAY', price: 1499, quantity: 500, remaining: 500, sortOrder: 4 },
      { name: 'Couple Weekend (2 pax)', kind: 'COUPLE', price: 6499, quantity: 150, remaining: 88, minOrder: 1, maxOrder: 1, sortOrder: 5 },
    ],
  },
  {
    slug: 'lol-palace-standup-special',
    title: 'LOL PALACE — Stand-Up Special ft. Vikram Sethi',
    category: 'comedy',
    summary: 'Vikram Sethi tapes his new hour at the city’s loudest comedy club — plus two of India’s sharpest openers.',
    description:
      'A no-holds-barred 90 minutes from Vikram Sethi as he locks his new special. Expect corporate satire, Delhi traffic philosophy, and the bit about his mother-in-law that went viral twice.\n\nTwo openers. One legendary venue. Phones pouched at the door — the special is being filmed for release, and your laughter may be immortalized.',
    city: 'delhi', venueName: 'Punchline Comedy Club', venueAddress: '2nd Floor, DLF Avenue, Saket, New Delhi',
    venueLat: 28.5245, venueLng: 77.2066, minAge: 18, featuredCity: 'delhi',
    startAt: istDate(2026, 8, 5, 19), endAt: istDate(2026, 8, 5, 21, 30), doorsAt: istDate(2026, 8, 5, 18, 30),
    dressCode: 'Smart casual.', tags: ['standup', 'comedy', 'special', 'delhi', 'filming'],
    lineup: [
      { name: 'Vikram Sethi', role: 'Headliner' }, { name: 'Nidhi Rao', role: 'Feature act' }, { name: 'Jaspreet Gill', role: 'Host' },
    ],
    customFields: [{ key: 'laugh_consent', label: 'I consent to being filmed as part of the audience.', type: 'CHECKBOX', required: true }],
    views: 8945, checkoutStarts: 720, checkoutCompletes: 340,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Early Bird', kind: 'EARLYBIRD', price: 499, quantity: 120, remaining: 0, sortOrder: 0 },
      { name: 'General Admission', kind: 'GENERAL', price: 799, quantity: 300, remaining: 145, sortOrder: 1 },
      { name: 'VIP Front Row', kind: 'VIP', price: 1499, quantity: 40, remaining: 30, sortOrder: 2 },
      { name: 'Student', kind: 'STUDENT', price: 399, quantity: 80, remaining: 40, description: 'Valid student ID required at entry.', sortOrder: 3 },
    ],
  },
  {
    slug: 'scale-conf-2026',
    title: 'SCALE CONF 2026',
    category: 'conferences',
    summary: 'India’s sharpest product & growth conference — 40 speakers, 2 days, 1,200 builders, zero filler.',
    description:
      'Two days of operator-led talks on how Indian startups actually scale: unit economics, GTM in tier-2 India, AI-native product teams, and the fundraising playbooks no one puts in a deck.\n\nSCALE is anti-fluff: 25-minute talks, 10-minute rebuttals, and hallway time engineered for deals. Tracks: Product, Growth, Engineering, and Fintech.',
    city: 'bengaluru', venueName: 'BIC Convention Centre', venueAddress: 'Residency Road, Bengaluru',
    venueLat: 12.9352, venueLng: 77.6245, minAge: 0, featured: true,
    startAt: istDate(2026, 8, 18, 9), endAt: istDate(2026, 8, 19, 18), doorsAt: istDate(2026, 8, 18, 8),
    dressCode: 'Startup formal: sneakers allowed, blazers optional.',
    tags: ['conference', 'startups', 'product', 'growth', 'bengaluru'],
    lineup: [
      { name: 'Revathi Menon', role: 'Keynote — Head of Product, Finly' }, { name: 'Aakash Dholakia', role: 'Growth track' },
      { name: 'Pranav Sood', role: 'Engineering track' }, { name: 'Sana Merchant', role: 'Fintech track' },
    ],
    customFields: [
      { key: 'company', label: 'Company / college name', type: 'TEXT', required: false },
      { key: 'diet', label: 'Dietary preference', type: 'SELECT', required: true, options: ['Veg', 'Non-veg', 'Jain', 'Vegan'] },
    ],
    views: 15700, checkoutStarts: 1180, checkoutCompletes: 560,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Super Early Bird', kind: 'EARLYBIRD', price: 3999, quantity: 150, remaining: 0, sortOrder: 0 },
      { name: 'Student', kind: 'STUDENT', price: 2499, quantity: 200, remaining: 64, sortOrder: 1 },
      { name: 'General Admission', kind: 'GENERAL', price: 5499, quantity: 600, remaining: 388, sortOrder: 2 },
      { name: 'VIP + Speaker Dinner', kind: 'VIP', price: 9999, quantity: 60, remaining: 21, sortOrder: 3 },
      { name: 'Group of 4', kind: 'GROUP', price: 19996, quantity: 100, remaining: 100, minOrder: 1, maxOrder: 1, sortOrder: 4 },
    ],
  },
  {
    slug: 'ceramic-lab-handbuilding',
    title: 'Ceramic Lab — Handbuilding Workshop',
    category: 'workshops',
    summary: 'A three-hour, hands-on ceramics workshop — slab, coil and pinch, with firing included. Clay-stained fingers guaranteed.',
    description:
      'Get your hands into 10 kilos of stoneware clay. This beginner-friendly session covers the three classic handbuilding techniques and ends with you glazing two pieces of your own, fired and shipped to you in two weeks.\n\nAll materials, aprons and a slow Sunday playlist provided. Limited to 20 seats so everyone gets real instruction time.',
    city: 'pune', venueName: 'Studio Clayloft', venueAddress: 'Model Colony, Shivajinagar, Pune',
    venueLat: 18.5089, venueLng: 73.926, minAge: 16,
    startAt: istDate(2026, 8, 12, 14), endAt: istDate(2026, 8, 12, 17, 30), doorsAt: istDate(2026, 8, 12, 13, 45),
    tags: ['ceramics', 'workshop', 'handbuilding', 'pune', 'weekend'],
    customFields: [{ key: 'experience', label: 'Have you worked with clay before?', type: 'SELECT', required: false, options: ['Never', 'A few times', 'Regularly'] }],
    views: 3120, checkoutStarts: 210, checkoutCompletes: 96,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'General Admission', kind: 'GENERAL', price: 1200, quantity: 20, remaining: 9, sortOrder: 0 },
      { name: 'Couple / Friends (2 pax)', kind: 'COUPLE', price: 2000, quantity: 10, remaining: 6, minOrder: 1, maxOrder: 1, sortOrder: 1 },
      { name: 'Materials Kit (add-on)', kind: 'ADDON', price: 300, quantity: 50, remaining: 50, addon: true, description: 'Take-home starter kit: 2kg clay, 3 tools, glaze samples.', sortOrder: 2 },
    ],
  },
  {
    slug: 'spice-street-food-festival',
    title: 'SPICE STREET Food Festival',
    category: 'food',
    summary: 'A weekend of 80+ food stalls, live grills, regional pop-ups and a chai garden along the Bandra promenade.',
    description:
      'Two days, eighty stalls, one promenade. SPICE STREET brings the country’s favourite street kitchens to Bandra: Delhi chaat masters, Kolkata roll legends, Hyderabad biryani dynasties and a dessert alley that should be illegal.\n\nLive cooking battles every evening, a kids zone, and a chai garden for the adults in all of us.',
    city: 'mumbai', venueName: 'Bandra Promenade Grounds', venueAddress: 'Carter Road, Bandra West, Mumbai',
    venueLat: 19.0596, venueLng: 72.8295, minAge: 0, venueType: 'OUTDOOR',
    startAt: istDate(2026, 8, 20, 11), endAt: istDate(2026, 8, 21, 22),
    tags: ['food', 'festival', 'streetfood', 'mumbai', 'family'],
    views: 6890, checkoutStarts: 410, checkoutCompletes: 205,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Day Pass', kind: 'DAY', price: 299, quantity: 2000, remaining: 1620, sortOrder: 0 },
      { name: 'Weekend Pass', kind: 'WEEKEND', price: 499, quantity: 1500, remaining: 1290, sortOrder: 1 },
      { name: 'Family Pack (4)', kind: 'GROUP', price: 1600, quantity: 300, remaining: 262, minOrder: 1, maxOrder: 1, sortOrder: 2 },
      { name: 'VIP Tasting Trail', kind: 'VIP', price: 1499, quantity: 100, remaining: 41, sortOrder: 3 },
    ],
  },
  {
    slug: 'warehouse-sessions-006',
    title: 'WAREHOUSE SESSIONS // 006',
    category: 'underground',
    summary: 'Invite-only session in a disclosed-on-RSVP location. Password holders enter; the curious apply.',
    description:
      'SESSIONS 006 continues the invite-only series. Location is disclosed only to confirmed guests 6 hours before doors. Capacity is deliberately small, the sound is deliberately large.\n\nYou need either an invite code or the password to unlock tickets. No phones. No cameras. No set times — trust the room.',
    city: 'delhi', venueName: 'Undisclosed Warehouse', venueAddress: 'Disclosed 6 hours before doors (Okhla industrial belt)',
    venueLat: 28.6692, venueLng: 77.1112, minAge: 21, secretLocation: true,
    startAt: istDate(2026, 8, 26, 22), endAt: istDate(2026, 8, 27, 5), doorsAt: istDate(2026, 8, 26, 21, 30),
    dressCode: 'Dark colours. No flash.', tags: ['invite-only', 'warehouse', 'secret', 'delhi'],
    views: 4210, checkoutStarts: 180, checkoutCompletes: 120,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Invite Access', kind: 'INVITE', price: 0, quantity: 60, remaining: 18, visible: false, hiddenLink: true, accessCode: 'WHS006', sortOrder: 0 },
      { name: 'Password Entry', kind: 'PASSWORD', price: 1499, quantity: 40, remaining: 40, visible: false, accessCode: 'VAULT22', sortOrder: 1 },
    ],
  },
  {
    slug: 'neon-nights-couples-night',
    title: 'NEON NIGHTS — Couples Night',
    category: 'nightlife',
    summary: 'The city’s favourite couples night: UV decor, R&B and afrobeats, a complimentary welcome drink and tables that matter.',
    description:
      'NEON NIGHTS transforms Club Neon every Friday. This edition is couples night: UV body paint station, slow-jam hours after midnight, and a playlist that starts at R&B and ends at sunrise.\n\nCouple passes admit two. Tables come with mixers and priority entry.',
    city: 'pune', venueName: 'Club Neon', venueAddress: 'Koregaon Park, Pune',
    venueLat: 18.5196, venueLng: 73.8553, minAge: 21,
    startAt: istDate(2026, 8, 4, 21), endAt: istDate(2026, 8, 5, 3), doorsAt: istDate(2026, 8, 4, 20, 30),
    dressCode: 'Neon accents encouraged. Entry discretion advised.',
    tags: ['nightlife', 'couples', 'pune', 'club', 'weekend'],
    views: 7430, checkoutStarts: 690, checkoutCompletes: 315,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Couple Entry (2 pax)', kind: 'COUPLE', price: 1800, quantity: 80, remaining: 37, minOrder: 1, maxOrder: 1, description: 'Admits two, includes welcome drinks.', sortOrder: 0 },
      { name: 'Female Entry', kind: 'FEMALE', price: 600, quantity: 60, remaining: 28, sortOrder: 1 },
      { name: 'General Admission', kind: 'GENERAL', price: 1200, quantity: 100, remaining: 61, sortOrder: 2 },
      { name: 'Table for 6', kind: 'TABLE', price: 8000, quantity: 8, remaining: 5, minOrder: 1, maxOrder: 1, description: 'Premium table, mixers, 1 premium bottle.', sortOrder: 3 },
    ],
  },
  {
    slug: 'loop-electronic-concert',
    title: 'LOOP — An Evening of Electronic',
    category: 'concerts',
    summary: 'A seated-turned-standing audiovisual concert: three live electronic acts and a light rig built for the venue.',
    description:
      'LOOP is the concert for people who close their eyes at shows. Three acts, each performing live — no DJ sets, no filler — with a lighting rig designed around the room’s architecture.\n\nSeated start, standing by the second act, ringing ears by the third.',
    city: 'bengaluru', venueName: 'Fandom Arena', venueAddress: 'Koramangala, Bengaluru',
    venueLat: 12.9719, venueLng: 77.5937, minAge: 16,
    startAt: istDate(2026, 9, 10, 19), endAt: istDate(2026, 9, 10, 23), doorsAt: istDate(2026, 9, 10, 18),
    tags: ['concert', 'electronic', 'live', 'bengaluru'],
    lineup: [
      { name: 'KRIA', role: 'Live modular' }, { name: 'TENTH FLOOR', role: 'Live band + electronics' }, { name: 'AURUM', role: 'AV set' },
    ],
    views: 5640, checkoutStarts: 330, checkoutCompletes: 150,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Early Bird', kind: 'EARLYBIRD', price: 999, quantity: 200, remaining: 64, sortOrder: 0 },
      { name: 'General Admission', kind: 'GENERAL', price: 1499, quantity: 400, remaining: 400, sortOrder: 1 },
      { name: 'VIP Balcony', kind: 'VIP', price: 2999, quantity: 60, remaining: 60, sortOrder: 2 },
      { name: 'Backstage Access', kind: 'BACKSTAGE', price: 5999, quantity: 10, remaining: 10, description: 'Soundcheck access, artist lounge, signed setlist.', sortOrder: 3 },
    ],
  },
  {
    slug: 'art-after-dark',
    title: 'ART AFTER DARK',
    category: 'art',
    summary: 'The gallery stays open past midnight: installations, performance art, and a courtyard with live jazz.',
    description:
      'ART AFTER DARK turns The White Cube into a nocturnal exhibition. Six new media installations, two performance pieces an hour, and a courtyard quartet playing until the last visitor leaves.\n\nEntry is free with RSVP; the VIP preview includes a curator walkthrough and an artist Q&A.',
    city: 'mumbai', venueName: 'The White Cube', venueAddress: 'Kala Ghoda, Fort, Mumbai',
    venueLat: 19.0753, venueLng: 72.8233, minAge: 0,
    startAt: istDate(2026, 8, 19, 18), endAt: istDate(2026, 8, 20, 1),
    tags: ['art', 'gallery', 'night', 'mumbai', 'free'],
    views: 2980, checkoutStarts: 240, checkoutCompletes: 190,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Free RSVP', kind: 'RSVP', price: 0, quantity: 400, remaining: 310, sortOrder: 0 },
      { name: 'VIP Preview + Curator Walk', kind: 'VIP', price: 499, quantity: 50, remaining: 22, sortOrder: 1 },
    ],
  },
  {
    slug: 'startup-mixer-bengaluru',
    title: 'STARTUP MIXER // Bengaluru',
    category: 'networking',
    summary: '300 founders, investors and operators. Structured speed networking, then unstructured everything else.',
    description:
      'The monthly mixer where the city’s builders actually talk to each other. A structured hour of speed networking, an open hour of honest conversations, and a closing session where three founders pitch to the room — no decks allowed.\n\nFree RSVP for operators; paid tiers include the investor lounge and dinner.',
    city: 'bengaluru', venueName: 'BIC Convention Centre', venueAddress: 'Residency Road, Bengaluru',
    venueLat: 12.9352, venueLng: 77.6245, minAge: 18,
    startAt: istDate(2026, 8, 9, 18, 30), endAt: istDate(2026, 8, 9, 22),
    tags: ['networking', 'startups', 'mixer', 'bengaluru'],
    views: 5110, checkoutStarts: 380, checkoutCompletes: 240,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Free RSVP', kind: 'RSVP', price: 0, quantity: 200, remaining: 142, sortOrder: 0 },
      { name: 'Operator Pass', kind: 'GENERAL', price: 299, quantity: 100, remaining: 55, description: 'Includes dinner.', sortOrder: 1 },
      { name: 'Investor Lounge', kind: 'VIP', price: 1499, quantity: 30, remaining: 14, sortOrder: 2 },
    ],
  },
  {
    slug: 'monsoon-run-10k',
    title: 'MONSOON RUN 10K',
    category: 'sports',
    summary: 'A timed 10K along Marine Drive in the rain — chip timing, pacers, and breakfast on the promenade.',
    description:
      'The city’s wettest, happiest race. A flat, fast 10K along Marine Drive with pacers from 50 to 80 minutes, chip timing, and monsoon-proof medals.\n\nRace kit includes a dri-fit tee (size selected at checkout), bib and finisher breakfast.',
    city: 'mumbai', venueName: 'Marine Drive Start Point', venueAddress: 'Marine Drive, Churchgate, Mumbai',
    venueLat: 18.9432, venueLng: 72.8236, minAge: 12, venueType: 'OUTDOOR',
    startAt: istDate(2026, 9, 4, 5, 30), endAt: istDate(2026, 9, 4, 9),
    customFields: [{ key: 'tshirt_size', label: 'Race tee size', type: 'SELECT', required: true, options: ['S', 'M', 'L', 'XL', 'XXL'] }],
    tags: ['running', '10k', 'marathon', 'mumbai', 'fitness'],
    views: 8760, checkoutStarts: 540, checkoutCompletes: 260,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Early Bird', kind: 'EARLYBIRD', price: 799, quantity: 300, remaining: 0, sortOrder: 0 },
      { name: 'General', kind: 'GENERAL', price: 1099, quantity: 500, remaining: 355, sortOrder: 1 },
      { name: 'Squad of 5', kind: 'GROUP', price: 3500, quantity: 60, remaining: 41, minOrder: 1, maxOrder: 1, sortOrder: 2 },
    ],
  },
  {
    slug: 'laugh-riot-open-mic',
    title: 'LAUGH RIOT — Open Mic',
    category: 'comedy',
    summary: 'Twelve new comics, one mic, zero mercy. The audience decides who comes back.',
    description:
      'The proving ground. Twelve first-timers and circuit regulars testing new material; you score each set and the top two earn a paid slot next month.\n\nEntry is free with RSVP — donations keep the mic open and fund the winner’s slot.',
    city: 'delhi', venueName: 'Punchline Comedy Club', venueAddress: '2nd Floor, DLF Avenue, Saket, New Delhi',
    venueLat: 28.5245, venueLng: 77.2066, minAge: 18,
    startAt: istDate(2026, 7, 30, 20), endAt: istDate(2026, 7, 30, 22, 30),
    tags: ['openmic', 'comedy', 'delhi', 'free'],
    views: 2030, checkoutStarts: 160, checkoutCompletes: 130,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Free RSVP', kind: 'RSVP', price: 0, quantity: 120, remaining: 44, sortOrder: 0 },
      { name: 'Donation (pay what you like)', kind: 'DONATION', price: 50, quantity: 500, remaining: 500, description: 'Minimum ₹50 — supports the open mic fund.', sortOrder: 1 },
    ],
  },
  {
    slug: 'desert-stage-dubai',
    title: 'DESERT STAGE',
    category: 'festivals',
    summary: 'gatezero goes international: a two-day desert festival outside Dubai with global headliners.',
    description:
      'Our first international flagship. Two nights in the desert, global headliners, and the production values of a festival ten times the size.\n\nTickets are priced in AED. Shuttle packages from the city are available at checkout as an add-on.',
    city: 'dubai', venueName: 'Desert Arena', venueAddress: 'Al Qudra Desert, Dubai, UAE',
    venueLat: 25.0905, venueLng: 55.3267, minAge: 21, venueType: 'OUTDOOR', featured: true,
    startAt: istDate(2026, 9, 23, 18), endAt: istDate(2026, 9, 25, 4),
    dressCode: 'Desert nights get cold — bring layers.', tags: ['dubai', 'desert', 'festival', 'international'],
    lineup: [
      { name: 'MASSANO', role: 'Headliner — Night 1' }, { name: 'INDIRA PAGANOTTO', role: 'Headliner — Night 2' },
    ],
    views: 4470, checkoutStarts: 260, checkoutCompletes: 118,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Early Bird Weekend', kind: 'EARLYBIRD', price: 349, currency: 'AED', quantity: 300, remaining: 0, sortOrder: 0 },
      { name: 'GA Weekend', kind: 'GENERAL', price: 449, currency: 'AED', quantity: 800, remaining: 512, sortOrder: 1 },
      { name: 'VIP Weekend', kind: 'VIP', price: 899, currency: 'AED', quantity: 150, remaining: 96, sortOrder: 2 },
      { name: 'City Shuttle (add-on)', kind: 'ADDON', price: 49, currency: 'AED', quantity: 500, remaining: 500, addon: true, sortOrder: 3 },
    ],
  },
  {
    slug: 'kolkata-kitchen-walk',
    title: 'KOLKATA KITCHEN — Street Food Walk',
    category: 'food',
    summary: 'A guided evening walk through Kolkata’s legendary food lanes — 8 stops, 12 dishes, one very happy stomach.',
    description:
      'A three-hour walking feast through the lanes that made Kolkata famous. Rolls, kathi, jhalmuri, mishti and the secret puchka stall locals pretend doesn’t exist.\n\nSmall groups of 15, an expert food guide, and water carried for you.',
    city: 'kolkata', venueName: 'Park Street Meet Point', venueAddress: 'Park Street, Kolkata',
    venueLat: 22.5544, venueLng: 88.3511, minAge: 0, venueType: 'OUTDOOR',
    startAt: istDate(2026, 8, 27, 17), endAt: istDate(2026, 8, 27, 20, 30),
    tags: ['food', 'walk', 'kolkata', 'streetfood'],
    views: 1890, checkoutStarts: 120, checkoutCompletes: 58,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Food Walk Pass', kind: 'GENERAL', price: 599, quantity: 30, remaining: 15, sortOrder: 0 },
    ],
  },
  {
    slug: 'chennai-tech-talk',
    title: 'CHENNAI TECH TALK — AI & Fintech',
    category: 'conferences',
    summary: 'An evening of sharp talks on AI in fintech — fraud detection, credit underwriting and the agentic future.',
    description:
      'Three talks, one panel, and a lobby full of Chennai’s fintech builders. Focus: how AI is rewiring lending, payments and fraud — with real production stories, not slides.',
    city: 'chennai', venueName: 'Tidel Park Auditorium', venueAddress: 'Taramani, Chennai',
    venueLat: 12.9889, venueLng: 80.2462, minAge: 0,
    startAt: istDate(2026, 9, 16, 17), endAt: istDate(2026, 9, 16, 21),
    tags: ['conference', 'ai', 'fintech', 'chennai'],
    lineup: [{ name: 'Dr. Lakshmi V', role: 'Keynote' }, { name: 'Hari Subramanian', role: 'Fraud ML' }],
    views: 2340, checkoutStarts: 140, checkoutCompletes: 71,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Early Bird', kind: 'EARLYBIRD', price: 599, quantity: 100, remaining: 22, sortOrder: 0 },
      { name: 'General Admission', kind: 'GENERAL', price: 799, quantity: 300, remaining: 300, sortOrder: 1 },
    ],
  },
  {
    slug: 'heritage-by-night',
    title: 'HERITAGE BY NIGHT',
    category: 'art',
    summary: 'The old city after dark: a lantern-lit walking tour of Ahmedabad’s pols, ending with a courtyard music session.',
    description:
      'Walk the 600-year-old pols of Ahmedabad by lantern light. A historian-guide narrates the city’s secrets; the walk ends in a restored courtyard with a classical music session and chai.',
    city: 'ahmedabad', venueName: 'Old City Pol Gate', venueAddress: 'Manek Chowk, Ahmedabad',
    venueLat: 23.0238, venueLng: 72.588, minAge: 0, venueType: 'OUTDOOR',
    startAt: istDate(2026, 8, 13, 18, 30), endAt: istDate(2026, 8, 13, 21, 30),
    tags: ['heritage', 'walk', 'ahmedabad', 'culture'],
    views: 1320, checkoutStarts: 90, checkoutCompletes: 40,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Heritage Walk Pass', kind: 'GENERAL', price: 399, quantity: 40, remaining: 18, sortOrder: 0 },
    ],
  },
  {
    slug: 'design-sprint-hyderabad',
    title: 'DESIGN SPRINT // Hyderabad',
    category: 'workshops',
    summary: 'A full-day design sprint: learn the GV method by running it on a real product challenge.',
    description:
      'One day, one real challenge, the full five-phase sprint compressed and run properly. Teams of four, expert facilitation, and a working prototype demoed to a panel by evening.',
    city: 'hyderabad', venueName: 'HITEX Innovation Hall', venueAddress: 'Kothaguda, Hyderabad',
    venueLat: 17.4474, venueLng: 78.3762, minAge: 18,
    startAt: istDate(2026, 8, 20, 9), endAt: istDate(2026, 8, 20, 19),
    tags: ['design', 'workshop', 'sprint', 'hyderabad'],
    views: 2210, checkoutStarts: 150, checkoutCompletes: 66,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Early Bird', kind: 'EARLYBIRD', price: 799, quantity: 40, remaining: 8, sortOrder: 0 },
      { name: 'General Admission', kind: 'GENERAL', price: 999, quantity: 60, remaining: 60, sortOrder: 1 },
    ],
  },
  {
    slug: 'fashion-forward-drop',
    title: 'FASHION FORWARD — Streetwear Drop',
    category: 'fashion',
    summary: 'Independent labels, one night: a live streetwear drop with 12 homegrown brands and a runway on the loading dock.',
    description:
      'Twelve independent Indian streetwear labels drop exclusive pieces for one night only. Runway on the loading dock, DJ booth in a shipping container, and first access for RSVP holders.',
    city: 'mumbai', venueName: 'The White Cube', venueAddress: 'Kala Ghoda, Fort, Mumbai',
    venueLat: 19.0753, venueLng: 72.8233, minAge: 16,
    startAt: istDate(2026, 9, 11, 17), endAt: istDate(2026, 9, 11, 23),
    tags: ['fashion', 'streetwear', 'drop', 'mumbai'],
    views: 4120, checkoutStarts: 310, checkoutCompletes: 154,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Free RSVP', kind: 'RSVP', price: 0, quantity: 300, remaining: 188, sortOrder: 0 },
      { name: 'First Access + Goodie Bag', kind: 'VIP', price: 1999, quantity: 50, remaining: 31, sortOrder: 1 },
    ],
  },
  {
    slug: 'mixdown-masterclass-online',
    title: 'MIXDOWN MASTERCLASS // Online',
    category: 'workshops',
    summary: 'A live-streamed mixing masterclass with a touring FOH engineer — stems, buses and the loudness wars.',
    description:
      'Two hours, live online: a touring front-of-house engineer breaks down a real multitrack session from raw stems to festival-ready master. Q&A throughout.\n\nStreamed live from Mumbai. Recording access for 30 days included with every ticket.',
    city: 'mumbai', venueName: 'Streamed Live Online', venueAddress: 'Broadcast from Mumbai — join from anywhere',
    venueLat: 19.076, venueLng: 72.8777, format: 'ONLINE', minAge: 0,
    startAt: istDate(2026, 8, 8, 19, 30), endAt: istDate(2026, 8, 8, 21, 30),
    tags: ['online', 'masterclass', 'music', 'production'],
    views: 980, checkoutStarts: 60, checkoutCompletes: 30,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Live Access + Recording', kind: 'GENERAL', price: 499, quantity: 500, remaining: 442, sortOrder: 0 },
    ],
  },
  // ---------- past events (history, settlements, check-ins) ----------
  {
    slug: 'summer-jam-festival',
    title: 'SUMMER JAM FESTIVAL',
    category: 'festivals',
    summary: 'Pune’s biggest summer festival — indie, electronic and everything in between. (Completed)',
    description: 'Two days of music under the Pune summer sky. Thank you to the 3,000 of you who made it historic.',
    city: 'pune', venueName: 'Ishanya Grounds', venueAddress: 'Yerwada, Pune',
    venueLat: 18.5599, venueLng: 73.8815, minAge: 18, venueType: 'OUTDOOR',
    startAt: istDate(2026, 6, 18, 15), endAt: istDate(2026, 6, 19, 23),
    tags: ['festival', 'pune', 'summer'],
    views: 24310, checkoutStarts: 2010, checkoutCompletes: 1420,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'Early Bird', kind: 'EARLYBIRD', price: 999, quantity: 300, remaining: 0, sortOrder: 0 },
      { name: 'GA', kind: 'GENERAL', price: 1499, quantity: 1200, remaining: 0, sortOrder: 1 },
      { name: 'VIP', kind: 'VIP', price: 2999, quantity: 200, remaining: 0, sortOrder: 2 },
      { name: 'Weekend Pass', kind: 'WEEKEND', price: 2499, quantity: 800, remaining: 0, sortOrder: 3 },
    ],
  },
  {
    slug: 'standup-mayhem',
    title: 'STAND-UP MAYHEM',
    category: 'comedy',
    summary: 'Six comics, one explosive night in Mumbai. (Completed)',
    description: 'A sold-out night of stand-up with six of the country’s best comics.',
    city: 'mumbai', venueName: 'Punchline Comedy Club', venueAddress: 'Bandra West, Mumbai',
    venueLat: 19.0596, venueLng: 72.8295, minAge: 18,
    startAt: istDate(2026, 5, 27, 19), endAt: istDate(2026, 5, 27, 22),
    tags: ['standup', 'comedy', 'mumbai'],
    views: 8210, checkoutStarts: 640, checkoutCompletes: 410,
    status: 'APPROVED', published: true,
    tiers: [
      { name: 'General Admission', kind: 'GENERAL', price: 699, quantity: 250, remaining: 0, sortOrder: 0 },
      { name: 'VIP', kind: 'VIP', price: 1299, quantity: 50, remaining: 0, sortOrder: 1 },
    ],
  },
  {
    slug: 'pixel-art-101',
    title: 'PIXEL ART 101',
    category: 'workshops',
    summary: 'An intro to pixel art with a working game artist. (Completed)',
    description: 'A hands-on session on pixel art fundamentals — everyone shipped a sprite.',
    city: 'pune', venueName: 'Studio Clayloft', venueAddress: 'Model Colony, Shivajinagar, Pune',
    venueLat: 18.5089, venueLng: 73.926, minAge: 12,
    startAt: istDate(2026, 7, 2, 11), endAt: istDate(2026, 7, 2, 14),
    tags: ['workshop', 'pixelart', 'pune'],
    views: 1450, checkoutStarts: 110, checkoutCompletes: 52,
    status: 'APPROVED', published: true,
    tiers: [{ name: 'General Admission', kind: 'GENERAL', price: 899, quantity: 25, remaining: 0, sortOrder: 0 }],
  },
  // ---------- moderation queue ----------
  {
    slug: 'silent-disco-riverside',
    title: 'SILENT DISCO // Riverside',
    category: 'nightlife',
    summary: 'A sunset silent disco on the riverside lawns — three channels, one dancefloor.',
    description: 'Three DJs, three channels, three hundred headsets. A sunset-to-midnight silent disco on the lawns.',
    city: 'delhi', venueName: 'Riverside Lawns', venueAddress: 'Yamuna Riverside, New Delhi',
    venueLat: 28.6271, venueLng: 77.2487, minAge: 18, venueType: 'OUTDOOR',
    startAt: istDate(2026, 8, 12, 18), endAt: istDate(2026, 8, 12, 23, 59),
    tags: ['silentdisco', 'delhi', 'nightlife'],
    views: 0, checkoutStarts: 0, checkoutCompletes: 0,
    status: 'PENDING', published: false,
    tiers: [
      { name: 'Early Bird', kind: 'EARLYBIRD', price: 499, quantity: 150, remaining: 150, sortOrder: 0 },
      { name: 'GA', kind: 'GENERAL', price: 799, quantity: 250, remaining: 250, sortOrder: 1 },
    ],
  },
  {
    slug: 'midnight-cycle-race',
    title: 'MIDNIGHT CYCLE RACE',
    category: 'sports',
    summary: 'A closed-road midnight criterium around the business district. Draft event.',
    description: 'Draft — a closed-road midnight criterium. Details being finalised.',
    city: 'bengaluru', venueName: 'MG Road Circuit', venueAddress: 'MG Road, Bengaluru',
    venueLat: 12.9758, venueLng: 77.606, minAge: 16, venueType: 'OUTDOOR',
    startAt: istDate(2026, 9, 3, 23), endAt: istDate(2026, 9, 4, 2),
    tags: ['cycling', 'race', 'bengaluru'],
    views: 0, checkoutStarts: 0, checkoutCompletes: 0,
    status: 'DRAFT', published: false,
    tiers: [{ name: 'Race Entry', kind: 'GENERAL', price: 499, quantity: 200, remaining: 200, sortOrder: 0 }],
  },
  {
    slug: 'pyramid-scheme-seminar',
    title: 'GET RICH QUICK SEMINAR',
    category: 'conferences',
    summary: 'A "wealth building" seminar that failed moderation.',
    description: 'This event was rejected during moderation for policy violations.',
    city: 'mumbai', venueName: 'TBD', venueAddress: 'TBD',
    venueLat: 19.076, venueLng: 72.8777, minAge: 18,
    startAt: istDate(2026, 9, 1, 10), endAt: istDate(2026, 9, 1, 12),
    tags: [],
    views: 0, checkoutStarts: 0, checkoutCompletes: 0,
    status: 'REJECTED', published: false,
    tiers: [{ name: 'Entry', kind: 'GENERAL', price: 999, quantity: 100, remaining: 100, sortOrder: 0 }],
  },
];

// ---------- companies ----------

const COMPANIES = [
  {
    slug: 'subzero-collective', name: 'SubZero Collective', tagline: 'Raw warehouse techno. Mumbai underground.',
    logoGlyph: '▲', city: 'mumbai', categories: ['underground', 'music', 'nightlife'], verified: true, followers: 2431, rating: 4.8, ratingCount: 214,
    description: 'An artist collective and promoter running Mumbai’s most consistent underground techno series. No frills, no phones on the floor, Funktion-One everything.',
    website: 'https://subzerocollective.example', socials: JSON.stringify({ instagram: 'subzero.collective', x: 'subzeromum', soundcloud: 'subzero-collective' }),
  },
  {
    slug: 'echostate-entertainment', name: 'EchoState Entertainment', tagline: 'Festivals worth the ferry.',
    logoGlyph: '✦', city: 'goa', categories: ['festivals', 'concerts'], verified: true, followers: 18920, rating: 4.7, ratingCount: 812,
    description: 'The crew behind ECHOES Festival. Ten years of building India’s most-loved electronic festivals on the Goan coast.',
    website: 'https://echostate.example', socials: JSON.stringify({ instagram: 'echostate.in', x: 'echostate' }),
  },
  {
    slug: 'laughlab-comedy', name: 'LaughLab Comedy', tagline: 'The city’s loudest comedy room.',
    logoGlyph: '⌂', city: 'delhi', categories: ['comedy'], verified: true, followers: 9840, rating: 4.9, ratingCount: 640,
    description: 'A comedy club and production house running stand-up specials, open mics and the occasional roast.',
    website: 'https://laughlab.example', socials: JSON.stringify({ instagram: 'laughlab' }),
  },
  {
    slug: 'pixelworks', name: 'PixelWorks', tagline: 'Hands-on creative workshops.',
    logoGlyph: '⚒', city: 'pune', categories: ['workshops', 'art'], verified: true, followers: 3210, rating: 4.6, ratingCount: 118,
    description: 'Workshops for makers — ceramics, pixel art, electronics and everything in between.',
    website: 'https://pixelworks.example', socials: JSON.stringify({ instagram: 'pixelworks.pune' }),
  },
  {
    slug: 'feaststreet', name: 'FeastStreet', tagline: 'India’s street food, curated.',
    logoGlyph: '◉', city: 'mumbai', categories: ['food', 'festivals'], verified: true, followers: 11240, rating: 4.5, ratingCount: 502,
    description: 'Food festivals and walking tours built with the country’s best street kitchens.',
    website: 'https://feaststreet.example', socials: JSON.stringify({ instagram: 'feaststreet' }),
  },
  {
    slug: 'conftech-events', name: 'ConfTech', tagline: 'Operator-led conferences, zero filler.',
    logoGlyph: '▣', city: 'bengaluru', categories: ['conferences', 'networking'], verified: true, followers: 7630, rating: 4.7, ratingCount: 388,
    description: 'Conferences and tech talks where the people who ship are the people on stage.',
    website: 'https://conftech.example', socials: JSON.stringify({ instagram: 'conftech.in', x: 'conftech' }),
  },
  {
    slug: 'neon-nights-co', name: 'Neon Nights Co', tagline: 'Friday nights, done right.',
    logoGlyph: '◐', city: 'pune', categories: ['nightlife'], verified: false, followers: 2140, rating: 4.2, ratingCount: 74,
    description: 'Weekly club nights in Pune. Verification in progress — we take our parties seriously, pinky promise.',
    website: 'https://neonnights.example', socials: JSON.stringify({ instagram: 'neon.nights.pune' }),
  },
  {
    slug: 'artblock-gallery', name: 'ArtBlock Gallery', tagline: 'Contemporary art, open late.',
    logoGlyph: '❖', city: 'mumbai', categories: ['art', 'fashion'], verified: true, followers: 5420, rating: 4.8, ratingCount: 176,
    description: 'A Kala Ghoda gallery for new media, performance and streetwear culture.',
    website: 'https://artblock.example', socials: JSON.stringify({ instagram: 'artblock.gallery' }),
  },
  {
    slug: 'soletude-live', name: 'Soletude Live', tagline: 'International festival production.',
    logoGlyph: '☀', city: 'dubai', categories: ['festivals', 'concerts'], verified: true, followers: 15030, rating: 4.9, ratingCount: 421,
    description: 'International festival producers behind DESERT STAGE. UAE-based, world-reaching.',
    website: 'https://soletude.example', socials: JSON.stringify({ instagram: 'soletude.live' }),
  },
  {
    slug: 'citystride-sports', name: 'CityStride Sports', tagline: 'Races that make cities move.',
    logoGlyph: '➤', city: 'mumbai', categories: ['sports'], verified: true, followers: 6510, rating: 4.7, ratingCount: 265,
    description: 'Chip-timed road races and cycling events across Indian metros.',
    website: 'https://citystride.example', socials: JSON.stringify({ instagram: 'citystride' }),
  },
  {
    slug: 'kraft-kollektiv', name: 'Kraft Kollektiv', tagline: 'Heritage and craft, after dark.',
    logoGlyph: '⌘', city: 'ahmedabad', categories: ['art', 'workshops'], verified: true, followers: 1930, rating: 4.6, ratingCount: 88,
    description: 'Walks and workshops around the old city’s crafts and stories.',
    website: 'https://kraftkollektiv.example', socials: JSON.stringify({ instagram: 'kraft.kollektiv' }),
  },
];

const COMPANY_BY_NAME: Record<string, string> = {
  'SUBZERO // Warehouse Techno': 'subzero-collective',
  'ECHOES FESTIVAL 2026': 'echostate-entertainment',
  'LOL PALACE — Stand-Up Special ft. Vikram Sethi': 'laughlab-comedy',
  'SCALE CONF 2026': 'conftech-events',
  'Ceramic Lab — Handbuilding Workshop': 'pixelworks',
  'SPICE STREET Food Festival': 'feaststreet',
  'WAREHOUSE SESSIONS // 006': 'subzero-collective',
  'NEON NIGHTS — Couples Night': 'neon-nights-co',
  'LOOP — An Evening of Electronic': 'echostate-entertainment',
  'ART AFTER DARK': 'artblock-gallery',
  'STARTUP MIXER // Bengaluru': 'conftech-events',
  'MONSOON RUN 10K': 'citystride-sports',
  'LAUGH RIOT — Open Mic': 'laughlab-comedy',
  'DESERT STAGE': 'soletude-live',
  'KOLKATA KITCHEN — Street Food Walk': 'feaststreet',
  'CHENNAI TECH TALK — AI & Fintech': 'conftech-events',
  'HERITAGE BY NIGHT': 'kraft-kollektiv',
  'DESIGN SPRINT // Hyderabad': 'pixelworks',
  'FASHION FORWARD — Streetwear Drop': 'artblock-gallery',
  'MIXDOWN MASTERCLASS // Online': 'echostate-entertainment',
  'SUMMER JAM FESTIVAL': 'echostate-entertainment',
  'STAND-UP MAYHEM': 'laughlab-comedy',
  'PIXEL ART 101': 'pixelworks',
  'SILENT DISCO // Riverside': 'neon-nights-co',
  'MIDNIGHT CYCLE RACE': 'citystride-sports',
  'GET RICH QUICK SEMINAR': 'neon-nights-co',
};

// ---------- main ----------

async function main() {
  console.log('[seed] wiping database…');
  const tables = [
    'AuditLog', 'CheckIn', 'Notification', 'TrackingEvent', 'Ad', 'BlogPost', 'NewsletterSub', 'Setting',
    'Review', 'Follow', 'SavedEvent', 'SupportTicket', 'Commission', 'Payout', 'PromoCode', 'Settlement',
    'Refund', 'Payment', 'Ticket', 'Attendee', 'OrderItem', 'Order', 'TicketType', 'Event', 'Venue',
    'CompanyMember', 'Company', 'Promoter', 'OrganizerProfile', 'User',
  ];
  for (const t of tables) {
    await prisma.$executeRawUnsafe(`DELETE FROM "${t}"`);
  }

  // ---- users ----
  console.log('[seed] users…');
  const demoUsers: { name: string; email: string; role: Role }[] = [
    { name: 'Aisha Verma', email: 'admin@gatezero.dev', role: 'ADMIN' },
    { name: 'Rohan Mehta', email: 'root@gatezero.dev', role: 'SUPERADMIN' },
    { name: 'Kabir Shah', email: 'customer@gatezero.dev', role: 'CUSTOMER' },
    { name: 'Dara Pillai', email: 'organizer@gatezero.dev', role: 'ORGANIZER' },
    { name: 'Sana Iyer', email: 'team@gatezero.dev', role: 'TEAM' },
    { name: 'Ankit Rao', email: 'promoter@gatezero.dev', role: 'PROMOTER' },
    { name: 'Meera Kulkarni', email: 'checkin@gatezero.dev', role: 'CHECKIN' },
  ];
  const userMap: Record<string, string> = {};
  for (const u of demoUsers) {
    const created = await prisma.user.create({
      data: { name: u.name, email: u.email, passwordHash, role: u.role, verifiedAt: new Date(), phone: '+91 98' + ri(10000000, 99999999) },
    });
    userMap[u.email] = created.id;
  }
  // buyer accounts (a subset get real logins; the rest are transaction records)
  for (const name of BUYER_NAMES) {
    const email = buyerEmail(name);
    const created = await prisma.user.create({
      data: { name, email, passwordHash, role: 'CUSTOMER', verifiedAt: new Date(), phone: '+91 97' + ri(10000000, 99999999) },
    });
    userMap[email] = created.id;
  }

  // ---- organizer profiles & companies ----
  console.log('[seed] companies…');
  const companyMap: Record<string, string> = {};
  const companyOwner: Record<string, string> = {};
  for (let i = 0; i < COMPANIES.length; i++) {
    const c = COMPANIES[i];
    const ownerEmail = i === 0 ? 'organizer@gatezero.dev' : `${c.slug}-owner@example.com`;
    let ownerId = userMap[ownerEmail];
    if (!ownerId) {
      const ownerName = c.name.split(' ')[0] + ' HQ';
      const owner = await prisma.user.create({
        data: { name: ownerName, email: ownerEmail, passwordHash, role: 'ORGANIZER', verifiedAt: new Date() },
      });
      ownerId = owner.id;
      userMap[ownerEmail] = ownerId;
    }
    const company = await prisma.company.create({
      data: {
        slug: c.slug, name: c.name, tagline: c.tagline, logoGlyph: c.logoGlyph,
        description: c.description, website: c.website, socials: c.socials, city: c.city,
        categories: JSON.stringify(c.categories),
        status: c.verified ? 'VERIFIED' : 'UNVERIFIED',
        verifiedAt: c.verified ? subDays(new Date(), ri(30, 400)) : null,
        followers: c.followers, rating: c.rating, ratingCount: c.ratingCount,
        ownerId,
      },
    });
    companyMap[c.slug] = company.id;
    companyOwner[c.slug] = ownerId;
    await prisma.organizerProfile.create({
      data: {
        userId: ownerId, type: 'COMPANY', legalName: c.name,
        pan: 'AABC' + String(ri(1000, 9999)) + 'P', gstin: '27AABCS' + String(ri(1000, 9999)) + '1Z5',
        bankName: pick(['HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra']),
        bankAccount: 'XXXX' + ri(1000, 9999), bankIfsc: pick(['HDFC0000123', 'ICIC0000456', 'UTIB0000789']),
        address: `${c.city} HQ`, city: c.city, status: 'APPROVED', verifiedAt: subDays(new Date(), ri(10, 300)),
        agreementAt: subDays(new Date(), ri(10, 300)),
      },
    });
    if (c.slug === 'subzero-collective') {
      await prisma.companyMember.create({
        data: { companyId: company.id, userId: userMap['team@gatezero.dev'], role: 'STAFF' },
      });
      await prisma.companyMember.create({
        data: { companyId: company.id, userId: ownerId, role: 'OWNER' },
      });
    }
  }

  // ---- venues ----
  console.log('[seed] venues…');
  const venueRows: { name: string; city: string; address: string; latitude: number; longitude: number; capacity: number; indoor: boolean }[] = [
    { name: 'The Underground Vault', city: 'mumbai', address: 'Unit 7, Kamala Mills Compound, Lower Parel', latitude: 19.0178, longitude: 72.833, capacity: 800, indoor: true },
    { name: 'Vagator Hilltop', city: 'goa', address: 'Hilltop Grounds, Vagator', latitude: 15.6021, longitude: 73.7338, capacity: 4000, indoor: false },
    { name: 'Punchline Comedy Club', city: 'delhi', address: '2nd Floor, DLF Avenue, Saket', latitude: 28.5245, longitude: 77.2066, capacity: 350, indoor: true },
    { name: 'BIC Convention Centre', city: 'bengaluru', address: 'Residency Road', latitude: 12.9352, longitude: 77.6245, capacity: 1500, indoor: true },
    { name: 'Studio Clayloft', city: 'pune', address: 'Model Colony, Shivajinagar', latitude: 18.5089, longitude: 73.926, capacity: 40, indoor: true },
    { name: 'Bandra Promenade Grounds', city: 'mumbai', address: 'Carter Road, Bandra West', latitude: 19.0596, longitude: 72.8295, capacity: 5000, indoor: false },
    { name: 'Club Neon', city: 'pune', address: 'Koregaon Park', latitude: 18.5196, longitude: 73.8553, capacity: 400, indoor: true },
    { name: 'Fandom Arena', city: 'bengaluru', address: 'Koramangala', latitude: 12.9719, longitude: 77.5937, capacity: 900, indoor: true },
    { name: 'The White Cube', city: 'mumbai', address: 'Kala Ghoda, Fort', latitude: 19.0753, longitude: 72.8233, capacity: 500, indoor: true },
    { name: 'Marine Drive Start Point', city: 'mumbai', address: 'Marine Drive, Churchgate', latitude: 18.9432, longitude: 72.8236, capacity: 3000, indoor: false },
    { name: 'Ishanya Grounds', city: 'pune', address: 'Yerwada', latitude: 18.5599, longitude: 73.8815, capacity: 6000, indoor: false },
    { name: 'Tidel Park Auditorium', city: 'chennai', address: 'Taramani', latitude: 12.9889, longitude: 80.2462, capacity: 600, indoor: true },
    { name: 'HITEX Innovation Hall', city: 'hyderabad', address: 'Kothaguda', latitude: 17.4474, longitude: 78.3762, capacity: 700, indoor: true },
    { name: 'Desert Arena', city: 'dubai', address: 'Al Qudra Desert', latitude: 25.0905, longitude: 55.3267, capacity: 6000, indoor: false },
    { name: 'Park Street Meet Point', city: 'kolkata', address: 'Park Street', latitude: 22.5544, longitude: 88.3511, capacity: 100, indoor: false },
    { name: 'Old City Pol Gate', city: 'ahmedabad', address: 'Manek Chowk', latitude: 23.0238, longitude: 72.588, capacity: 100, indoor: false },
  ];
  const venueMap: Record<string, string> = {};
  for (const v of venueRows) {
    const row = await prisma.venue.create({ data: v });
    venueMap[v.name] = row.id;
  }

  // ---- events + tiers ----
  console.log('[seed] events & ticket tiers…');
  const eventMap: Record<string, { id: string; tiers: Record<string, string>; companyId: string; organizerUserId: string }> = {};
  for (const e of EVENTS) {
    const companySlug = COMPANY_BY_NAME[e.title];
    const companyId = companyMap[companySlug];
    const organizerUserId = companyOwner[companySlug];
    const venueId = venueMap[e.venueName] ?? null;
    const created = await prisma.event.create({
      data: {
        slug: e.slug, title: e.title, category: e.category, summary: e.summary, description: e.description,
        city: e.city, venueId, venueName: e.venueName, venueAddress: e.venueAddress,
        venueLat: e.venueLat, venueLng: e.venueLng,
        format: (e.format as EventFormat) ?? 'PHYSICAL', venueType: (e.venueType as VenueType) ?? 'INDOOR',
        minAge: e.minAge ?? 0, dressCode: e.dressCode, entryPolicy: ENTRY_POLICY, phonePolicy: PHONE_POLICY,
        refundPolicy: REFUND_POLICY, safety: SAFETY,
        lineup: JSON.stringify(e.lineup ?? []), schedule: JSON.stringify(e.schedule ?? []),
        faqs: JSON.stringify(faqs(e.faqs ?? [])),
        customFields: JSON.stringify(e.customFields ?? []), consentFields: JSON.stringify(e.consentFields ?? []),
        tags: JSON.stringify(e.tags ?? []),
        featured: e.featured ?? false, featuredCity: e.featuredCity ?? null,
        status: (e.status as EventStatus) ?? 'APPROVED', published: e.published ?? false,
        secretLocation: e.secretLocation ?? false,
        startAt: e.startAt, endAt: e.endAt, doorsAt: e.doorsAt ?? null,
        views: e.views ?? 0, checkoutStarts: e.checkoutStarts ?? 0, checkoutCompletes: e.checkoutCompletes ?? 0,
        organizerId: companyId, organizerUserId,
        publishedAt: e.published === false ? null : subDays(e.startAt, ri(20, 45)),
      },
    });
    const tiers: Record<string, string> = {};
    for (let i = 0; i < e.tiers.length; i++) {
      const t = e.tiers[i];
      const tier = await prisma.ticketType.create({
        data: {
          eventId: created.id, name: t.name, kind: (t.kind as TicketKind) ?? 'GENERAL',
          description: t.description, price: Math.round(t.price * 100),
          currency: t.currency ?? 'INR', quantity: t.quantity,
          remaining: t.remaining ?? t.quantity, minOrder: t.minOrder ?? 1,
          maxOrder: t.maxOrder ?? 10, perUserLimit: t.perUserLimit ?? 10,
          visible: t.visible ?? true, accessCode: t.accessCode ?? null, hiddenLink: t.hiddenLink ?? false,
          refundable: t.refundable ?? true, addon: t.addon ?? false,
          sortOrder: t.sortOrder ?? i,
          salesStart: subDays(e.startAt, 30), salesEnd: e.endAt,
        },
      });
      tiers[t.name] = tier.id;
    }
    eventMap[e.slug] = { id: created.id, tiers, companyId, organizerUserId };
  }

  // ---- promoters & promo codes ----
  console.log('[seed] promoters & promo codes…');
  const promoterUser = userMap['promoter@gatezero.dev'];
  const promoter = await prisma.promoter.create({
    data: {
      userId: promoterUser, status: 'APPROVED', bio: 'Event pages, reels and WhatsApp groups across Mumbai nightlife. 50k+ combined reach.',
      payoutAccount: 'UPI: ankit@okbank',
      totalEarned: 0, totalPaid: 0,
    },
  });
  // pending promoter for the admin queue
  const pendingPromoterUser = await prisma.user.create({
    data: { name: 'Ritika Sen', email: 'ritika.promoter@example.com', passwordHash, role: 'PROMOTER', verifiedAt: new Date() },
  });
  await prisma.promoter.create({
    data: { userId: pendingPromoterUser.id, status: 'PENDING', bio: 'Fashion & art promoter. 20k followers on Instagram.' },
  });

  const subzeroEvent = eventMap['subzero-warehouse-techno'];
  const echoesEvent = eventMap['echoes-festival-goa'];
  const scaleEvent = eventMap['scale-conf-2026'];
  const neonEvent = eventMap['neon-nights-couples-night'];
  const warehouseEvent = eventMap['warehouse-sessions-006'];

  const promos: Prisma.PromoCodeUncheckedCreateInput[] = [
    { code: 'GATEZERO10', type: 'PERCENT', value: 10, scope: 'PLATFORM', maxUses: 5000, usedCount: 214, active: true, expiresAt: addDays(new Date(), 120), minOrder: 0 },
    { code: 'ECHOES20', type: 'PERCENT', value: 20, scope: 'EVENT', eventId: echoesEvent.id, organizerId: echoesEvent.companyId, maxUses: 500, usedCount: 96, active: true, expiresAt: addDays(new Date(), 60), minOrder: 250000 },
    { code: 'SUBZERO15', type: 'PERCENT', value: 15, scope: 'EVENT', eventId: subzeroEvent.id, organizerId: subzeroEvent.companyId, maxUses: 300, usedCount: 51, active: true, expiresAt: subzeroEvent ? undefined : undefined },
    { code: 'SCALE500', type: 'FIXED', value: 50000, scope: 'EVENT', eventId: scaleEvent.id, organizerId: scaleEvent.companyId, maxUses: 200, usedCount: 18, active: true, minOrder: 400000 },
    { code: 'NEON-FRI', type: 'PERCENT', value: 10, scope: 'EVENT', eventId: neonEvent.id, organizerId: neonEvent.companyId, maxUses: 100, usedCount: 12, active: true },
    { code: 'ANKIT-RAO', type: 'PERCENT', value: 10, scope: 'EVENT', eventId: subzeroEvent.id, organizerId: subzeroEvent.companyId, affiliateId: promoter.id, commissionType: 'PERCENT', commissionValue: 10, maxUses: 200, usedCount: 23, active: true },
    { code: 'OLDCODE10', type: 'PERCENT', value: 10, scope: 'PLATFORM', active: false, expiresAt: subDays(new Date(), 30) },
    { code: 'SOLD100', type: 'PERCENT', value: 20, scope: 'EVENT', eventId: echoesEvent.id, organizerId: echoesEvent.companyId, maxUses: 100, usedCount: 100, active: true },
    { code: 'WHS006-INV', type: 'PERCENT', value: 100, scope: 'EVENT', eventId: warehouseEvent.id, organizerId: warehouseEvent.companyId, maxUses: 60, usedCount: 42, active: true, minOrder: 0 },
  ];
  for (const p of promos) {
    const data: Prisma.PromoCodeUncheckedCreateInput = { ...p, expiresAt: p.expiresAt ?? addDays(new Date(), 45) };
    await prisma.promoCode.create({ data });
  }

  // ---- orders, attendees, tickets, payments ----
  console.log('[seed] orders, tickets, payments…');
  const cfg = { platformFeePct: 5, paymentFeePct: 2, gstPct: 18, minimumFee: 2000 };
  const methods = ['UPI', 'UPI', 'UPI', 'CARD', 'CARD', 'WALLET', 'NETBANKING'];

  const orderNos = new Set<string>();
  function orderNo() {
    let n = '';
    do { n = 'GZ-' + ri(100000, 999999) + ri(1000, 9999); } while (orderNos.has(n));
    orderNos.add(n);
    return n;
  }

  async function seedOrder(opts: {
    eventSlug: string;
    tierName: string;
    qty: number;
    daysAgo: number; // relative to event start
    status?: 'PAID' | 'PENDING' | 'FAILED' | 'REFUNDED';
    promo?: string;
    buyerEmail?: string;
    source?: string;
    checkin?: boolean;
    refundReason?: string;
    gateway?: string;
    answers?: Record<string, string>;
  }) {
    const ev = eventMap[opts.eventSlug];
    if (!ev) { console.error('[seed] missing event slug:', opts.eventSlug); return; }
    const tierId = ev.tiers[opts.tierName];
    const tier = await prisma.ticketType.findUnique({ where: { id: tierId } });
    if (!tier) return;
    const unitPrice = tier.price;
    const subtotal = unitPrice * opts.qty;
    const currency = tier.currency ?? 'INR';

    // discount via promo
    let discount = 0;
    let promoCodeId: string | null = null;
    let affiliateId: string | null = null;
    if (opts.promo) {
      const promo = await prisma.promoCode.findUnique({ where: { code: opts.promo } });
      if (promo) {
        promoCodeId = promo.id;
        affiliateId = promo.affiliateId;
        discount = promo.type === 'PERCENT' ? Math.floor((subtotal * promo.value) / 100) : Math.min(subtotal, promo.value);
      }
    }
    const breakdown = computeBreakdown(subtotal, discount, cfg, currency);
    const status = opts.status ?? 'PAID';
    const createdAt = subDays(new Date(), opts.daysAgo);
    const email = opts.buyerEmail ?? buyerEmail(pick(BUYER_NAMES));
    const buyerName = email.split('@')[0].split('.').map((s) => s[0].toUpperCase() + s.slice(1)).join(' ');
    const isGuestOrder = !userMap[email];

    const order = await prisma.order.create({
      data: {
        orderNo: orderNo(), userId: userMap[email] ?? null, guestEmail: email, guestName: buyerName,
        guestPhone: '+91 98' + ri(10000000, 99999999),
        eventId: ev.id, status: status as OrderStatus,
        subtotal, discount, platformFee: breakdown.platformFee, paymentFee: breakdown.paymentFee, gst: breakdown.gst,
        total: breakdown.total, currency,
        promoCode: opts.promo ?? null, promoCodeId, affiliateId,
        utmSource: opts.source ?? null,
        idempotencyKey: 'seed-' + orderNo(),
        createdAt, paidAt: status === 'PAID' ? addHours(createdAt, 0) : null,
        lockExpiresAt: status === 'PENDING' ? addHours(createdAt, 1) : null,
        items: { create: [{ ticketTypeId: tierId, qty: opts.qty, unitPrice, lineTotal: subtotal }] },
      },
    });

    // attendees (1 per order for simplicity; bulk orders create one attendee record)
    const attendee = await prisma.attendee.create({
      data: {
        orderId: order.id, ticketTypeId: tierId, name: buyerName, email: email,
        phone: '+91 98' + ri(10000000, 99999999), qty: opts.qty,
        answers: JSON.stringify(opts.answers ?? {}),
      },
    });

    // payments
    if (status === 'PAID' || status === 'REFUNDED') {
      const method = pick(methods) as PaymentMethod;
      await prisma.payment.create({
        data: {
          orderId: order.id, method, gateway: opts.gateway ?? 'sandbox',
          gatewayRef: 'pay_' + Math.random().toString(36).slice(2, 14),
          status: status === 'REFUNDED' ? 'REFUNDED' : 'SUCCESS', amount: breakdown.total,
          paidAt: addHours(createdAt, 0),
        },
      });
    } else if (status === 'FAILED') {
      await prisma.payment.create({
        data: {
          orderId: order.id, method: pick(methods) as PaymentMethod, gateway: 'sandbox',
          gatewayRef: 'pay_' + Math.random().toString(36).slice(2, 14),
          status: 'FAILED', amount: breakdown.total, failureReason: pick(['Card declined (insufficient funds)', 'UPI timeout', 'Bank rejected the transaction']),
        },
      });
    }

    // tickets + check-ins for paid orders
    if (status === 'PAID' || status === 'REFUNDED') {
      for (let i = 0; i < opts.qty; i++) {
        const ticket = await prisma.ticket.create({
          data: {
            ticketNo: 'GZT-' + ri(10000, 99999).toString().toUpperCase() + '-' + Math.random().toString(36).slice(2, 5).toUpperCase(),
            orderId: order.id, eventId: ev.id, attendeeId: attendee.id, ticketTypeId: tierId,
            status: status === 'REFUNDED' ? 'REFUNDED' : opts.checkin ? 'USED' : 'VALID',
            qrToken: '',
          },
        });
        const token = signTicketToken(ticket.id);
        await prisma.ticket.update({ where: { id: ticket.id }, data: { qrToken: token } });
        if (opts.checkin && status === 'PAID') {
          await prisma.checkIn.create({
            data: {
              ticketId: ticket.id, eventId: ev.id, staffId: userMap['checkin@gatezero.dev'],
              action: 'CHECKIN', source: pick(['QR', 'QR', 'QR', 'MANUAL']), at: new Date(2026, 6, 18, 16 + Math.floor(rand() * 6)),
            },
          });
        }
      }
      // affiliate commission
      if (affiliateId) {
        const commissionPct = 10;
        await prisma.commission.create({
          data: {
            promoterId: affiliateId, orderId: order.id, eventId: ev.id,
            amount: Math.floor((subtotal - discount) * commissionPct / 100),
            status: pick(['PENDING', 'PENDING', 'PENDING', 'PAID']),
          },
        });
      }
      if (opts.source === 'affiliate') {
        await prisma.trackingEvent.create({
          data: { kind: 'PURCHASE', eventId: ev.id, promoterId: affiliateId, source: 'affiliate', medium: 'referral', campaign: opts.promo ?? undefined, createdAt },
        });
      }
    }

    if (status === 'REFUNDED' && opts.refundReason) {
      await prisma.refund.create({
        data: {
          orderId: order.id, amount: breakdown.total, reason: opts.refundReason, status: 'PROCESSED',
          requestedBy: email, processedBy: userMap['admin@gatezero.dev'], processedAt: addHours(createdAt, 30),
        },
      });
    }
    return order;
  }

  // past events — heavy sales + check-ins
  for (const { slug, tiers, total } of [
    { slug: 'summer-jam-festival', tiers: ['Early Bird', 'GA', 'VIP', 'Weekend Pass'], total: 55 },
    { slug: 'standup-mayhem', tiers: ['General Admission', 'VIP'], total: 40 },
    { slug: 'pixel-art-101', tiers: ['General Admission'], total: 20 },
  ]) {
    for (let i = 0; i < total; i++) {
      await seedOrder({
        eventSlug: slug, tierName: pick(tiers), qty: pick([1, 1, 1, 2, 2, 4]),
        daysAgo: ri(1, 25), status: 'PAID', checkin: rand() < 0.82,
        promo: slug === 'summer-jam-festival' && rand() < 0.2 ? 'GATEZERO10' : undefined,
        source: pick(['google', 'google', 'instagram', 'instagram', 'direct', 'whatsapp']),
      });
    }
  }
  // a couple of refunds on past events
  await seedOrder({ eventSlug: 'summer-jam-festival', tierName: 'GA', qty: 2, daysAgo: 15, status: 'REFUNDED', refundReason: 'Could not travel — requested 5 days before the event.' });
  await seedOrder({ eventSlug: 'standup-mayhem', tierName: 'General Admission', qty: 1, daysAgo: 12, status: 'REFUNDED', refundReason: 'Double booking by customer.' });
  // failed payments
  await seedOrder({ eventSlug: 'summer-jam-festival', tierName: 'VIP', qty: 1, daysAgo: 10, status: 'FAILED' });
  await seedOrder({ eventSlug: 'standup-mayhem', tierName: 'General Admission', qty: 2, daysAgo: 9, status: 'FAILED' });
  // abandoned pending order
  await seedOrder({ eventSlug: 'pixel-art-101', tierName: 'General Admission', qty: 1, daysAgo: 3, status: 'PENDING' });

  // upcoming events — live sales
  const upcomingSeeds: { slug: string; tier: string; qty: number[]; n: number; promo?: string; checkin?: boolean }[] = [
    { slug: 'subzero-warehouse-techno', tier: 'Phase 1', qty: [1, 1, 2, 2], n: 18, promo: 'SUBZERO15' },
    { slug: 'subzero-warehouse-techno', tier: 'Phase 1', qty: [1, 2], n: 9, promo: 'ANKIT-RAO' },
    { slug: 'subzero-warehouse-techno', tier: 'VIP Mezzanine', qty: [1, 2], n: 6 },
    { slug: 'echoes-festival-goa', tier: 'Phase 1 Weekend', qty: [1, 2, 2, 4], n: 16, promo: 'ECHOES20' },
    { slug: 'echoes-festival-goa', tier: 'Weekend VIP', qty: [1, 2], n: 5 },
    { slug: 'echoes-festival-goa', tier: 'Couple Weekend (2 pax)', qty: [1], n: 8 },
    { slug: 'lol-palace-standup-special', tier: 'General Admission', qty: [1, 2, 2], n: 12 },
    { slug: 'lol-palace-standup-special', tier: 'Student', qty: [1, 2], n: 5, promo: 'GATEZERO10' },
    { slug: 'scale-conf-2026', tier: 'General Admission', qty: [1, 2], n: 8, promo: 'SCALE500' },
    { slug: 'scale-conf-2026', tier: 'Student', qty: [1], n: 6 },
    { slug: 'neon-nights-couples-night', tier: 'Couple Entry (2 pax)', qty: [1], n: 7, promo: 'NEON-FRI' },
    { slug: 'neon-nights-couples-night', tier: 'Female Entry', qty: [1, 2], n: 5 },
    { slug: 'warehouse-sessions-006', tier: 'Invite Access', qty: [1], n: 6, promo: 'WHS006-INV' },
    { slug: 'monsoon-run-10k', tier: 'General', qty: [1, 2], n: 7 },
    { slug: 'monsoon-run-10k', tier: 'Squad of 5', qty: [1], n: 3 },
    { slug: 'spice-street-food-festival', tier: 'Weekend Pass', qty: [1, 2, 4], n: 9 },
    { slug: 'spice-street-food-festival', tier: 'Family Pack (4)', qty: [1], n: 4 },
    { slug: 'art-after-dark', tier: 'Free RSVP', qty: [1, 2], n: 10 },
    { slug: 'startup-mixer-bengaluru', tier: 'Free RSVP', qty: [1], n: 8 },
    { slug: 'loop-electronic-concert', tier: 'Early Bird', qty: [1, 2], n: 6 },
    { slug: 'ceramic-lab-handbuilding', tier: 'General Admission', qty: [1, 2], n: 5 },
    { slug: 'fashion-forward-drop', tier: 'Free RSVP', qty: [1, 2], n: 5 },
    { slug: 'desert-stage-dubai', tier: 'GA Weekend', qty: [1, 2], n: 6 },
    { slug: 'laugh-riot-open-mic', tier: 'Free RSVP', qty: [1, 2], n: 6 },
    { slug: 'kolkata-kitchen-walk', tier: 'Food Walk Pass', qty: [1, 2], n: 4 },
    { slug: 'chennai-tech-talk', tier: 'Early Bird', qty: [1], n: 3 },
    { slug: 'heritage-by-night', tier: 'Heritage Walk Pass', qty: [1, 2], n: 3 },
    { slug: 'design-sprint-hyderabad', tier: 'Early Bird', qty: [1], n: 3 },
    { slug: 'mixdown-masterclass-online', tier: 'Live Access + Recording', qty: [1], n: 4 },
  ];
  for (const s of upcomingSeeds) {
    for (let i = 0; i < s.n; i++) {
      const buyer = pick(BUYER_NAMES);
      await seedOrder({
        eventSlug: s.slug, tierName: s.tier, qty: pick(s.qty), daysAgo: ri(0, 20),
        promo: s.promo && rand() < 0.6 ? s.promo : undefined,
        source: pick(['google', 'google', 'instagram', 'instagram', 'direct', 'whatsapp', 'affiliate']),
        buyerEmail: rand() < 0.5 ? buyerEmail(buyer) : buyerEmail(pick(BUYER_NAMES)),
        answers: { rave_experience: pick(['First time', '1-5', '5-10', 'Veteran']), tshirt_size: pick(['S', 'M', 'L', 'XL']) },
      });
    }
  }
  // one failed + one pending for the upcoming window
  await seedOrder({ eventSlug: 'subzero-warehouse-techno', tierName: 'Phase 1', qty: 2, daysAgo: 1, status: 'FAILED' });
  await seedOrder({ eventSlug: 'lol-palace-standup-special', tierName: 'General Admission', qty: 2, daysAgo: 0, status: 'PENDING' });

  // demo customer's own orders
  for (const spec of [
    { eventSlug: 'subzero-warehouse-techno', tierName: 'Phase 1', qty: 2, daysAgo: 6, promo: 'SUBZERO15' },
    { eventSlug: 'lol-palace-standup-special', tierName: 'VIP Front Row', qty: 2, daysAgo: 12 },
    { eventSlug: 'standup-mayhem', tierName: 'General Admission', qty: 2, daysAgo: 30, checkin: true },
  ]) {
    await seedOrder({ ...spec, buyerEmail: 'customer@gatezero.dev' });
  }

  // ---- tracking events (views/clicks for analytics) ----
  console.log('[seed] tracking events…');
  const publishedEvents = Object.entries(eventMap).filter(([slug]) => !['silent-disco-riverside', 'midnight-cycle-race', 'pyramid-scheme-seminar'].includes(slug));
  const sources = ['google', 'google', 'instagram', 'instagram', 'direct', 'direct', 'whatsapp', 'x'];
  for (let i = 0; i < 420; i++) {
    const [slug, ev] = pick(publishedEvents);
    const kind = rand() < 0.82 ? 'VIEW' : 'CLICK';
    await prisma.trackingEvent.create({
      data: {
        kind: kind as TrackKind, eventId: ev.id,
        source: pick(sources), medium: kind === 'CLICK' ? pick(['organic', 'cpc', 'social']) : undefined,
        createdAt: subDays(new Date(), ri(0, 28)),
      },
    });
  }

  // ---- settlements for past events ----
  console.log('[seed] settlements…');
  const pastEventOrders = await prisma.order.findMany({
    where: { eventId: { in: [eventMap['summer-jam-festival'].id, eventMap['standup-mayhem'].id, eventMap['pixel-art-101'].id] }, status: { in: ['PAID', 'REFUNDED', 'PARTIAL_REFUNDED'] } },
  });
  for (const [slug, status, scheduledFor] of [
    ['summer-jam-festival', 'PENDING', addDays(new Date(), 9)],
    ['standup-mayhem', 'PAID', subDays(new Date(), 20)],
    ['pixel-art-101', 'PENDING', addDays(new Date(), 14)],
  ] as const) {
    const ev = eventMap[slug];
    const orders = pastEventOrders.filter((o) => o.eventId === ev.id);
    const gross = orders.filter((o) => o.status === 'PAID').reduce((s, o) => s + o.subtotal, 0);
    const platformFee = orders.filter((o) => o.status === 'PAID').reduce((s, o) => s + o.platformFee, 0);
    const paymentFee = orders.filter((o) => o.status === 'PAID').reduce((s, o) => s + o.paymentFee, 0);
    const tax = orders.filter((o) => o.status === 'PAID').reduce((s, o) => s + o.gst, 0);
    const refunds = orders.filter((o) => o.status === 'REFUNDED').reduce((s, o) => s + o.total, 0);
    const net = Math.max(0, gross - platformFee - paymentFee - tax - refunds);
    await prisma.settlement.create({
      data: {
        eventId: ev.id, organizerId: ev.companyId, gross, platformFee, paymentFee, tax, refunds, net,
        status: status as SettlementStatus, scheduledFor,
        paidAt: status === 'PAID' ? subDays(new Date(), 18) : null,
        bankAccount: 'HDFC Bank ••••4521', invoiceNo: `GZ-INV-${slug.toUpperCase().slice(0, 8)}-${ri(100, 999)}`,
      },
    });
  }

  // ---- promoter payouts ----
  console.log('[seed] promoter commissions & payouts…');
  const commissions = await prisma.commission.findMany({ where: { promoterId: promoter.id } });
  const totalEarned = commissions.reduce((s, c) => s + c.amount, 0);
  const paid = commissions.filter((c) => c.status === 'PAID');
  const totalPaid = paid.reduce((s, c) => s + c.amount, 0);
  await prisma.promoter.update({ where: { id: promoter.id }, data: { totalEarned, totalPaid } });
  if (paid.length > 0) {
    await prisma.payout.create({
      data: { promoterId: promoter.id, amount: totalPaid, status: 'PAID', account: 'UPI: ankit@okbank', paidAt: subDays(new Date(), 6) },
    });
  }
  await prisma.payout.create({
    data: { promoterId: promoter.id, amount: Math.floor(totalEarned * 0.4), status: 'PENDING', account: 'UPI: ankit@okbank' },
  });

  // ---- engagement: saves, follows, reviews ----
  console.log('[seed] saves, follows, reviews…');
  const demoCustomerId = userMap['customer@gatezero.dev'];
  for (const slug of ['subzero-warehouse-techno', 'echoes-festival-goa', 'scale-conf-2026', 'monsoon-run-10k']) {
    await prisma.savedEvent.create({ data: { userId: demoCustomerId, eventId: eventMap[slug].id } });
  }
  const allUsers = Object.values(userMap);
  for (let i = 0; i < 90; i++) {
    try {
      await prisma.savedEvent.create({
        data: { userId: pick(allUsers), eventId: pick(publishedEvents)[1].id },
      });
    } catch { /* duplicate save — fine */ }
  }
  for (const cSlug of Object.keys(companyMap)) {
    for (let i = 0; i < ri(2, 8); i++) {
      try {
        await prisma.follow.create({ data: { userId: pick(allUsers), companyId: companyMap[cSlug] } });
      } catch { /* dup */ }
    }
  }
  await prisma.follow.create({ data: { userId: demoCustomerId, companyId: companyMap['subzero-collective'] } });
  await prisma.follow.create({ data: { userId: demoCustomerId, companyId: companyMap['echostate-entertainment'] } });

  const reviewBodies = [
    'Flawless production. Entry took under a minute with the QR ticket.',
    'Great event, smooth ticketing. Will book again.',
    'The staff were helpful and the venue was exactly as described.',
    'Zero friction from booking to entry. Rare.',
    'Good lineup, slightly long bar queues, but overall solid.',
    'Verified organizer and it showed — everything ran on time.',
  ];
  for (const [cSlugRaw, verified] of COMPANIES.map((c) => [c.slug, c.verified] as const)) {
    const cSlug = String(cSlugRaw);
    const n = verified ? ri(3, 6) : ri(1, 2);
    for (let i = 0; i < n; i++) {
      await prisma.review.create({
        data: {
          userId: pick(allUsers), companyId: companyMap[cSlug], rating: ri(4, 5),
          body: pick(reviewBodies), status: 'PUBLISHED',
        },
      });
    }
  }

  // ---- ads ----
  console.log('[seed] ads…');
  await prisma.ad.create({
    data: {
      kind: 'BANNER', title: 'ECHOES FESTIVAL 2026', subtitle: 'Phase 1 passes live — Goa, Nov 6-8 · from ₹3,499',
      eventId: echoesEvent.id, organizerId: echoesEvent.companyId, city: 'goa', active: true, priority: 2,
      impressions: 40210, clicks: 1890,
    },
  });
  await prisma.ad.create({
    data: {
      kind: 'BANNER', title: 'SCALE CONF 2026', subtitle: 'Bengaluru, Sep 18-19 · student passes from ₹2,499',
      eventId: scaleEvent.id, organizerId: scaleEvent.companyId, city: 'bengaluru', active: true, priority: 1,
      impressions: 28800, clicks: 940,
    },
  });
  await prisma.ad.create({
    data: {
      kind: 'FEATURED_EVENT', title: 'SUBZERO // Warehouse Techno', subtitle: 'Mumbai · Aug 29',
      eventId: subzeroEvent.id, organizerId: subzeroEvent.companyId, city: 'mumbai', active: true, priority: 3,
      impressions: 12400, clicks: 640,
    },
  });

  // ---- support tickets ----
  console.log('[seed] support tickets…');
  await prisma.supportTicket.create({
    data: {
      ticketNo: 'SUP-20260801A', userId: demoCustomerId, email: 'customer@gatezero.dev',
      subject: 'Refund for double-booked order', body: 'I accidentally booked twice for STAND-UP MAYHEM. Can you cancel one order?',
      category: 'REFUND', status: 'IN_PROGRESS', priority: 'HIGH', orderId: (await prisma.order.findFirst({ where: { userId: demoCustomerId } }))?.id,
      replies: JSON.stringify([{ from: 'staff', body: 'Hi Kabir, we found the duplicate. A refund has been initiated — 5-7 business days.', at: subDays(new Date(), 2).toISOString() }]),
    },
  });
  await prisma.supportTicket.create({
    data: {
      ticketNo: 'SUP-20260802B', userId: allUsers[5], email: buyerEmail(BUYER_NAMES[5]),
      subject: 'Report: event listing looks suspicious', body: 'The GET RICH QUICK SEMINAR event looks like a pyramid scheme. Please review.',
      category: 'REPORT', status: 'RESOLVED', priority: 'NORMAL', eventId: eventMap['pyramid-scheme-seminar'].id,
      replies: JSON.stringify([{ from: 'staff', body: 'Thanks — our moderation team reviewed and rejected this event.', at: subDays(new Date(), 4).toISOString() }]),
    },
  });
  await prisma.supportTicket.create({
    data: {
      ticketNo: 'SUP-20260803C', userId: allUsers[9], email: buyerEmail(BUYER_NAMES[9]),
      subject: 'Can I change attendee name on my ticket?', body: 'Bought 2 passes for SUBZERO, one friend can no longer make it.',
      category: 'EVENT_QUERY', status: 'OPEN', priority: 'NORMAL', eventId: subzeroEvent.id,
    },
  });

  // ---- notifications ----
  console.log('[seed] notifications…');
  await prisma.notification.create({
    data: { userId: demoCustomerId, type: 'ORDER', title: 'Tickets confirmed', body: 'Your SUBZERO // Warehouse Techno tickets are ready. Show the QR at entry.', link: '/account', channel: 'IN_APP' },
  });
  await prisma.notification.create({
    data: { userId: userMap['organizer@gatezero.dev'], type: 'EVENT', title: 'Sales update', body: 'SUBZERO Phase 1 is 71% sold. Consider releasing Phase 2 early.', link: '/organizer', channel: 'IN_APP' },
  });
  await prisma.notification.create({
    data: { userId: userMap['promoter@gatezero.dev'], type: 'SETTLEMENT', title: 'Commission payout', body: 'A payout of your earned commissions was processed.', link: '/promoter', channel: 'IN_APP' },
  });
  await prisma.notification.create({
    data: { userId: userMap['admin@gatezero.dev'], type: 'APPROVAL', title: 'New event pending approval', body: 'SILENT DISCO // Riverside is waiting in the moderation queue.', link: '/admin', channel: 'IN_APP' },
  });

  // ---- blog, newsletter, settings, audit ----
  console.log('[seed] blog, newsletter, settings, audit…');
  await prisma.blogPost.create({
    data: {
      slug: 'first-rave-survival-guide', title: 'Your first rave: a survival guide', category: 'guides', published: true,
      excerpt: 'Earplugs, water, and other things veterans wish someone told them.',
      body: 'Everyone remembers their first proper rave. Here is how to make sure the memory is a good one.\n\nWear earplugs. A warehouse system at full tilt can exceed safe listening levels; musician-grade plugs cost less than a snack and save your hearing.\n\nHydrate early. Free water stations exist at most gatezero underground events — use them before you are thirsty.\n\nPace yourself. Sets run six hours or more; arriving at peak energy is better than arriving at peak exhaustion.\n\nDress in layers. Concrete rooms swing from cold to hot in minutes. A locker or a small bag helps.\n\nAnd finally: phones down, occasionally. The best moment of the night is usually the one nobody filmed.',
    },
  });
  await prisma.blogPost.create({
    data: {
      slug: 'how-to-price-your-event-tickets', title: 'How to price your event tickets', category: 'organizers', published: true,
      excerpt: 'Phases, early birds and the psychology of the sold-out badge.',
      body: 'Pricing is the highest-leverage decision an organizer makes. Here is the framework that works on gatezero.\n\nStart with three phases. Early bird builds velocity and fills the room early; the middle phase is your margin engine; the final phase monetizes scarcity.\n\nNever discount into free. A ₹0 ticket attracts no-shows. A ₹99 ticket attracts the same audience minus the flakiness.\n\nSell the badge. "Selling fast" and "almost sold out" badges convert — because honesty compounds. gatezero shows them automatically from real inventory.\n\nPrice for the room, not the artist. A ₹500 ticket in a 400-cap room outsells a ₹1,500 ticket in a 1,000-cap hall, almost every time.',
    },
  });
  await prisma.blogPost.create({
    data: {
      slug: 'mumbai-underground-scene-report', title: 'The state of Mumbai’s underground', category: 'culture', published: true,
      excerpt: 'Warehouses, collectives and why the scene is moving east of the mills.',
      body: 'Mumbai’s underground has never been more alive — or more distributed.\n\nThe old mill districts remain the spiritual home, but new rooms are opening further east every quarter. Collectives run the calendar now; venues follow the collectives.\n\nWhat changed? Ticket prices stayed honest, phone policies went strict, and a new generation decided that dancing was the point.\n\ngatezero works with verified collectives to keep the listings honest — every underground event is vetted by humans before it goes live.',
    },
  });
  for (const e of ['fan@example.com', 'nightowl@example.com', 'planner@example.com']) {
    await prisma.newsletterSub.create({ data: { email: e, city: pick(['mumbai', 'delhi', 'bengaluru', 'goa', 'pune']) } });
  }
  await prisma.setting.create({
    data: { key: 'fees', value: JSON.stringify({ platformFeePct: 5, paymentFeePct: 2, gstPct: 18, minimumFee: 2000 }) },
  });
  await prisma.setting.create({
    data: { key: 'platform', value: JSON.stringify({ supportEmail: 'support@gatezero.dev', currency: 'INR', siteName: 'gatezero', holdPeriodDays: 7 }) },
  });
  await prisma.auditLog.create({
    data: { actorId: userMap['admin@gatezero.dev'], action: 'ORGANIZER_APPROVED', targetType: 'Company', targetId: companyMap['subzero-collective'], meta: JSON.stringify({ note: 'Documents verified' }) },
  });
  await prisma.auditLog.create({
    data: { actorId: userMap['root@gatezero.dev'], action: 'EVENT_APPROVED', targetType: 'Event', targetId: eventMap['subzero-warehouse-techno'].id, meta: JSON.stringify({}) },
  });
  await prisma.auditLog.create({
    data: { actorId: userMap['admin@gatezero.dev'], action: 'EVENT_REJECTED', targetType: 'Event', targetId: eventMap['pyramid-scheme-seminar'].id, meta: JSON.stringify({ reason: 'Policy violation: wealth schemes are not permitted.' }) },
  });

  console.log('[seed] done. Demo logins:');
  console.log('  customer  → customer@gatezero.dev');
  console.log('  organizer → organizer@gatezero.dev');
  console.log('  team      → team@gatezero.dev');
  console.log('  promoter  → promoter@gatezero.dev');
  console.log('  check-in  → checkin@gatezero.dev');
  console.log('  admin     → admin@gatezero.dev');
  console.log('  root      → root@gatezero.dev');
  console.log('  password for all: ' + PASSWORD);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

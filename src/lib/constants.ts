// ============================================================
// Platform constants — categories, cities, ticket kinds.
// Architecture note: currency/locale flow from here so adding a
// new market means extending these maps + a Settings override.
// ============================================================

export const SITE_NAME = 'gatezero';

export const CURRENCY = 'INR';

export type CategoryDef = {
  slug: string;
  name: string;
  glyph: string; // terminal glyph used in art & chips
  blurb: string;
};

export const CATEGORIES: CategoryDef[] = [
  { slug: 'music', name: 'Music', glyph: '♪', blurb: 'Gigs, live acts and listening rooms' },
  { slug: 'nightlife', name: 'Nightlife', glyph: '◐', blurb: 'Clubs, afterparties and late sessions' },
  { slug: 'underground', name: 'Underground', glyph: '▲', blurb: 'Warehouses, raves and the unlisted' },
  { slug: 'festivals', name: 'Festivals', glyph: '✦', blurb: 'Multi-stage, multi-day experiences' },
  { slug: 'concerts', name: 'Concerts', glyph: '♫', blurb: 'Artists, tours and one-off shows' },
  { slug: 'comedy', name: 'Comedy', glyph: '⌂', blurb: 'Stand-up, open mics and improv' },
  { slug: 'workshops', name: 'Workshops', glyph: '⚒', blurb: 'Hands-on learning and masterclasses' },
  { slug: 'conferences', name: 'Conferences', glyph: '▣', blurb: 'Industry summits and talks' },
  { slug: 'sports', name: 'Sports', glyph: '➤', blurb: 'Matches, races and tournaments' },
  { slug: 'food', name: 'Food & Drink', glyph: '◉', blurb: 'Festivals, tastings and pop-ups' },
  { slug: 'art', name: 'Art & Culture', glyph: '❖', blurb: 'Galleries, theatre and exhibits' },
  { slug: 'fashion', name: 'Fashion', glyph: '◆', blurb: 'Shows, pop-ups and drops' },
  { slug: 'networking', name: 'Networking', glyph: '⌘', blurb: 'Mixers, meetups and communities' },
  { slug: 'private', name: 'Private', glyph: '⛨', blurb: 'Invite-only and members events' },
];

export const categoryBySlug = (slug: string) =>
  CATEGORIES.find((c) => c.slug === slug) ?? { slug, name: slug, glyph: '■', blurb: '' };

export type CityDef = {
  slug: string;
  name: string;
  blurb: string;
  lat: number;
  lng: number;
  international?: boolean;
};

export const CITIES: CityDef[] = [
  { slug: 'mumbai', name: 'Mumbai', blurb: 'Maximum city, maximum events', lat: 19.076, lng: 72.8777 },
  { slug: 'delhi', name: 'Delhi', blurb: 'The capital circuit', lat: 28.6139, lng: 77.209 },
  { slug: 'bengaluru', name: 'Bengaluru', blurb: 'Tech city, live stages', lat: 12.9716, lng: 77.5946 },
  { slug: 'goa', name: 'Goa', blurb: 'Beach parties all season', lat: 15.2993, lng: 74.124 },
  { slug: 'pune', name: 'Pune', blurb: 'Culture meets campus energy', lat: 18.5204, lng: 73.8567 },
  { slug: 'hyderabad', name: 'Hyderabad', blurb: 'Pearl city soundscape', lat: 17.385, lng: 78.4867 },
  { slug: 'chennai', name: 'Chennai', blurb: 'Coastal stages and classics', lat: 13.0827, lng: 80.2707 },
  { slug: 'kolkata', name: 'Kolkata', blurb: 'City of joy, city of art', lat: 22.5726, lng: 88.3639 },
  { slug: 'ahmedabad', name: 'Ahmedabad', blurb: 'Heritage city, new energy', lat: 23.0225, lng: 72.5714 },
  { slug: 'dubai', name: 'Dubai', blurb: 'International hub', lat: 25.2048, lng: 55.2708, international: true },
];

export const cityBySlug = (slug: string) =>
  CITIES.find((c) => c.slug === slug) ?? { slug, name: slug, blurb: '', lat: 20.5937, lng: 78.9629 };

export type TicketKindDef = {
  kind: string;
  label: string;
  glyph: string;
};

export const TICKET_KINDS: TicketKindDef[] = [
  { kind: 'FREE', label: 'Free', glyph: '∅' },
  { kind: 'RSVP', label: 'RSVP', glyph: '✉' },
  { kind: 'EARLYBIRD', label: 'Early Bird', glyph: '◐' },
  { kind: 'PHASE1', label: 'Phase 1', glyph: '①' },
  { kind: 'PHASE2', label: 'Phase 2', glyph: '②' },
  { kind: 'PHASE3', label: 'Phase 3', glyph: '③' },
  { kind: 'GENERAL', label: 'General Admission', glyph: '▤' },
  { kind: 'VIP', label: 'VIP', glyph: '★' },
  { kind: 'BACKSTAGE', label: 'Backstage', glyph: '⛭' },
  { kind: 'COUPLE', label: 'Couple Entry', glyph: '⚭' },
  { kind: 'GROUP', label: 'Group Pass', glyph: '▦' },
  { kind: 'STUDENT', label: 'Student', glyph: '⌗' },
  { kind: 'FEMALE', label: 'Female Only', glyph: '♀' },
  { kind: 'TABLE', label: 'Table Reservation', glyph: '▣' },
  { kind: 'WEEKEND', label: 'Weekend Pass', glyph: '☀' },
  { kind: 'DAY', label: 'Day Pass', glyph: '◒' },
  { kind: 'INVITE', label: 'Invite Only', glyph: '⛨' },
  { kind: 'PASSWORD', label: 'Password Protected', glyph: '⚿' },
  { kind: 'HIDDEN', label: 'Hidden Link', glyph: '◌' },
  { kind: 'DONATION', label: 'Donation', glyph: '♡' },
  { kind: 'ADDON', label: 'Add-on', glyph: '＋' },
];

export const ticketKindLabel = (kind: string) =>
  TICKET_KINDS.find((k) => k.kind === kind)?.label ?? kind;

export const AGE_LABELS: Record<number, string> = {
  0: 'All ages',
  18: '18+',
  21: '21+',
  25: '25+',
};

export const INDIAN_PHONE_REGEX = /^(\+91[\s-]?)?[6-9]\d{9}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const UPI_REGEX = /^[\w.\-]{2,}@[a-zA-Z]{2,}$/;

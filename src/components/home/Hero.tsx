'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { Typewriter } from '@/components/shared/Typewriter';
import { BigText } from '@/components/shared/Art';
import { Button, ButtonLink } from '@/components/ui/Button';
import { logoAscii } from '@/lib/ascii';
import { CITIES, CATEGORIES } from '@/lib/constants';

function toLocalDateInput(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function Hero() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [date, setDate] = useState('');
  const [category, setCategory] = useState('');

  const logo = useMemo(() => logoAscii().join('\n'), []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (city) params.set('city', city);
    if (date) params.set('date', date);
    if (category) params.set('category', category);
    router.push(`/events${params.size ? `?${params.toString()}` : ''}`);
  };

  return (
    <section className="relative overflow-hidden border-b border-muted">
      <div className="mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 sm:pb-16 sm:pt-12">
        <div className="grid items-center gap-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <BigText text={logo} className="hidden text-fg sm:block" />
            <h1 className="sr-only">gatezero — find your next experience</h1>
            <p className="mt-2 text-2xl font-black leading-tight text-fg text-glow sm:mt-4 sm:text-4xl">
              <span className="text-muted">&gt;</span> <Typewriter text="find your next experience." />
            </p>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-fgdim">
              <span className="text-muted">//</span> underground raves, festivals, comedy, workshops and conferences —
              discover, book and scan in. the terminal for live events.
            </p>

            <form onSubmit={submit} className="window mt-6 p-3 sm:p-4" role="search">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-muted">
                $ gatezero search <span className="text-fg">--live</span>
              </p>
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="> event, artist, venue or organizer…"
                  aria-label="Search by event, artist, venue or organizer"
                  className="input pl-9 text-base"
                />
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                <div>
                  <label htmlFor="hero-city" className="sr-only">
                    City
                  </label>
                  <select id="hero-city" value={city} onChange={(e) => setCity(e.target.value)} className="input text-sm">
                    <option value="">--city: anywhere</option>
                    {CITIES.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="hero-date" className="sr-only">
                    Date
                  </label>
                  <input
                    id="hero-date"
                    type="date"
                    value={date}
                    min={toLocalDateInput(new Date())}
                    onChange={(e) => setDate(e.target.value)}
                    className="input text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="hero-category" className="sr-only">
                    Category
                  </label>
                  <select id="hero-category" value={category} onChange={(e) => setCategory(e.target.value)} className="input text-sm">
                    <option value="">--category: all</option>
                    {CATEGORIES.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.glyph} {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button type="submit" variant="primary" size="lg">
                  Explore Events
                </Button>
                <ButtonLink href="/organizer#for-organizers" size="lg">
                  List Your Event
                </ButtonLink>
                <p className="ml-auto hidden text-[10px] text-muted sm:block">
                  <span className="text-fg">2,400+</span> events · <span className="text-fg">10</span> cities ·{' '}
                  <span className="text-fg">0</span> nonsense
                </p>
              </div>
            </form>
          </div>

          {/* side terminal */}
          <div className="hidden lg:block">
            <div className="window">
              <div className="window-titlebar">
                <span>system.log</span>
                <span className="text-fg">[LIVE]</span>
              </div>
              <div className="space-y-2 p-4 text-xs leading-relaxed">
                <p className="text-fgdim">
                  <span className="text-muted">21:47:03</span> <span className="text-fg">[OK]</span> 2 tickets confirmed — SUBZERO // WAREHOUSE TECHNO
                </p>
                <p className="text-fgdim">
                  <span className="text-muted">21:44:12</span> <span className="text-amber">[WARN]</span> ECHOES FESTIVAL phase 1: 65% sold
                </p>
                <p className="text-fgdim">
                  <span className="text-muted">21:39:51</span> <span className="text-fg">[OK]</span> QR check-in: 412/500 scanned @ SUMMER JAM
                </p>
                <p className="text-fgdim">
                  <span className="text-muted">21:36:09</span> <span className="text-fg">[OK]</span> settlement released to LaughLab Comedy
                </p>
                <p className="text-fgdim">
                  <span className="text-muted">21:30:00</span> <span className="text-red">[ERR]</span> 1 failed UPI payment — auto-retry queued
                </p>
                <p className="text-fgdim">
                  <span className="text-muted">21:28:44</span> <span className="text-fg">[OK]</span> new organizer verified: SubZero Collective ✓
                </p>
                <p className="text-fgdim">
                  <span className="text-muted">21:25:17</span> <span className="text-amber">[WARN]</span> MONSOON RUN 10K early bird sold out
                </p>
                <p className="text-fg">
                  <span className="text-muted">21:22:00</span> $ waiting for your next command
                  <span aria-hidden="true" className="ml-1 inline-block h-3.5 w-2 animate-blink bg-fg" />
                </p>
              </div>
            </div>
            <p className="mt-3 text-center text-[10px] uppercase tracking-widest text-muted">
              ↑ real demo traffic — everything on this page is live data
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

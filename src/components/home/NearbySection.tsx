'use client';

import { useEffect, useState } from 'react';
import { LocateFixed, Loader2 } from 'lucide-react';
import { EventCard } from '@/components/events/EventCard';
import { SectionHeader } from './SectionHeader';
import { CITIES, cityBySlug } from '@/lib/constants';
import { Skeleton } from '@/components/ui/misc';
import type { EventCardData } from '@/lib/event-utils';

// ============================================================
// "Events near you" — explicit geolocation consent + manual
// city fallback. Never prompts without a user gesture.
// ============================================================

const FALLBACK_CITY = 'mumbai';

export function NearbySection() {
  const [city, setCity] = useState('');
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [events, setEvents] = useState<EventCardData[] | null>(null);
  const [loading, setLoading] = useState(true);

  const loadCity = async (slug: string) => {
    setLoading(true);
    setCity(slug);
    try {
      const res = await fetch(`/api/events?city=${slug}&limit=4&upcoming=1`);
      const data = await res.json();
      setEvents(data.events ?? []);
    } catch {
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCity(FALLBACK_CITY);
  }, []);

  const useLocation = () => {
    if (!('geolocation' in navigator)) {
      setGeoError('Geolocation is not supported by this browser.');
      return;
    }
    setLocating(true);
    setGeoError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setLocating(false);
        // nearest city by distance
        let best = CITIES[0].slug;
        let bestDist = Infinity;
        for (const c of CITIES) {
          const d = (c.lat - pos.coords.latitude) ** 2 + (c.lng - pos.coords.longitude) ** 2;
          if (d < bestDist) {
            bestDist = d;
            best = c.slug;
          }
        }
        await loadCity(best);
      },
      (err) => {
        setLocating(false);
        setGeoError(err.code === 1 ? 'Location permission denied — pick a city manually.' : 'Could not determine location — pick a city manually.');
      },
      { timeout: 8000 },
    );
  };

  return (
    <div>
      <SectionHeader title="EVENTS NEAR YOU" sub="> live events around your city" href="/events" linkLabel="all events" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={useLocation} disabled={locating} className="btn btn-sm">
          {locating ? <Loader2 size={12} className="animate-spin" /> : <LocateFixed size={12} />}
          {locating ? 'LOCATING…' : 'USE MY LOCATION'}
        </button>
        <label htmlFor="nearby-city" className="sr-only">
          Choose a city
        </label>
        <select id="nearby-city" value={city} onChange={(e) => loadCity(e.target.value)} className="input w-auto px-2 py-1 text-xs">
          {CITIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
        {geoError ? (
          <p role="alert" className="text-[11px] font-bold text-red">
            [ERR] {geoError}
          </p>
        ) : null}
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="window p-3">
              <Skeleton lines={4} />
            </div>
          ))}
        </div>
      ) : events && events.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {events.map((e) => (
            <EventCard key={e.id} event={e} />
          ))}
        </div>
      ) : (
        <div className="border border-dashed border-muted p-8 text-center">
          <p className="text-sm font-bold text-fg">// no events in {cityBySlug(city).name} right now</p>
          <p className="mt-1 text-xs text-fgdim">check another city, or check back soon — new events drop daily.</p>
        </div>
      )}
    </div>
  );
}

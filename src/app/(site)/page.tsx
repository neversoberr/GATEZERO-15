import { Hero } from '@/components/home/Hero';
import {
  TrendingEvents,
  CategoryGrid,
  FeaturedOrganizers,
  PopularCities,
  NearbyEvents,
  OrganizerSection,
  TrustSection,
  HomeBanner,
} from '@/components/home/sections';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  return (
    <>
      <Hero />
      <HomeBanner />
      <TrendingEvents />
      <CategoryGrid />
      <NearbyEvents />
      <FeaturedOrganizers />
      <PopularCities />
      <OrganizerSection />
      <TrustSection />
    </>
  );
}

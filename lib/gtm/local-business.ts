/**
 * Local Business dashboard helpers: filters, summary counts, CSV, map
 * projection, and the Treg catalog cost estimator. Pure functions — no I/O
 * and no paid API calls.
 */
import type { LocalBusiness, LocalBusinessRun } from '@/lib/gtm/schema';

export const LOCAL_BUSINESS_RATES = [
  { id: 'mapsdata.web.scrape.job.start', label: 'Every business of a kind in a city', unit: 'lead with email', usd: 0.0019 },
  { id: 'treg.google.serp.maps', label: 'Google Maps search', unit: 'search', usd: 0.00023 },
  { id: 'treg.google.maps.reviews', label: 'Reviews of one place', unit: 'page', usd: 0.00014 },
  { id: 'treg.facebook.user.profile', label: 'Facebook page: email, phone, likes', unit: 'page', usd: 0.0015 },
  { id: 'treg.instagram.user.profile', label: 'Instagram and YouTube accounts', unit: 'account', usd: 0.00084 },
  { id: 'treg.meta-ads.library.advertiser', label: 'Live ads on Meta and Google', unit: 'advertiser', usd: 0.0012 },
  { id: 'localfalcon.google.maps.rank', label: 'Google Maps rank at a point', unit: 'point', usd: 0.0064 },
  { id: 'openrouter.ai-judge.decide', label: 'Read and sort with Jev', unit: 'call', usd: 0.0005 },
] as const;

export const FULLY_RESEARCHED_USD = 0.08;

export type LocalBusinessFilters = {
  noWebsite: boolean;
  rated45: boolean;
  reviews20: boolean;
  hasEmail: boolean;
  hasLiveAds: boolean;
  notClosed: boolean;
  search: string;
};

export const EMPTY_FILTERS: LocalBusinessFilters = {
  noWebsite: false,
  rated45: false,
  reviews20: false,
  hasEmail: false,
  hasLiveAds: false,
  notClosed: false,
  search: '',
};

export function isOpportunity(b: LocalBusiness): boolean {
  return !b.closed && (!b.website || b.rating >= 4.5);
}

export function matchesFilters(b: LocalBusiness, filters: LocalBusinessFilters): boolean {
  if (filters.noWebsite && b.website) return false;
  if (filters.rated45 && b.rating < 4.5) return false;
  if (filters.reviews20 && b.reviewCount < 20) return false;
  if (filters.hasEmail && !b.email) return false;
  if (filters.hasLiveAds && b.liveAds < 1) return false;
  if (filters.notClosed && b.closed) return false;
  const q = filters.search.trim().toLowerCase();
  if (!q) return true;
  const hay = [b.name, b.category, b.neighborhood, b.address, b.phone, b.email, b.website, b.instagram?.handle]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return hay.includes(q);
}

export function filterBusinesses(businesses: LocalBusiness[], filters: LocalBusinessFilters): LocalBusiness[] {
  return businesses.filter((b) => matchesFilters(b, filters));
}

export function filterSummary(businesses: LocalBusiness[]) {
  return {
    count: businesses.length,
    withPhone: businesses.filter((b) => Boolean(b.phone)).length,
    withWebsite: businesses.filter((b) => Boolean(b.website)).length,
    withEmail: businesses.filter((b) => Boolean(b.email)).length,
    withAds: businesses.filter((b) => b.liveAds > 0).length,
  };
}

export function filterCaption(filters: LocalBusinessFilters, query: LocalBusinessRun['query']): string {
  const bits = [`${query.category} in ${query.location}`];
  if (filters.noWebsite) bits.push('no website');
  if (filters.rated45) bits.push('rated 4.5+');
  if (filters.reviews20) bits.push('20+ reviews');
  if (filters.hasEmail) bits.push('has an email');
  if (filters.hasLiveAds) bits.push('has live ads');
  if (filters.notClosed) bits.push('not closed');
  if (filters.search.trim()) bits.push(`search “${filters.search.trim()}”`);
  return bits.join(' · ');
}

export type CostEstimate = {
  filteredCount: number;
  withEmail: number;
  discoveryUsd: number;
  researchUsd: number;
  totalUsd: number;
};

/** Discovery scrape + ~$0.08 fully researched per filtered lead. Catalog rates only. */
export function estimateLocalBusinessCost(filtered: LocalBusiness[]): CostEstimate {
  const withEmail = filtered.filter((b) => Boolean(b.email)).length;
  const discoveryUsd = LOCAL_BUSINESS_RATES[1].usd + withEmail * LOCAL_BUSINESS_RATES[0].usd;
  const researchUsd = filtered.length * FULLY_RESEARCHED_USD;
  return {
    filteredCount: filtered.length,
    withEmail,
    discoveryUsd,
    researchUsd,
    totalUsd: discoveryUsd + researchUsd,
  };
}

export function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function leadsToCsv(businesses: LocalBusiness[]): string {
  const header = ['#', 'Business', 'Category', 'Neighborhood', 'Rating', 'Reviews', 'Phone', 'Email', 'Website', 'Instagram', 'Live Ads', 'Reply Rate', 'Maps Rank', 'Closed'];
  const rows = businesses.map((b, i) =>
    [
      String(i + 1),
      b.name,
      b.category,
      b.neighborhood,
      b.rating.toFixed(1),
      String(b.reviewCount),
      b.phone ?? '',
      b.email ?? '',
      b.website ?? '',
      b.instagram?.handle ?? '',
      String(b.liveAds),
      `${Math.round(b.replyRate * 100)}%`,
      b.mapsRank == null ? '' : String(b.mapsRank),
      b.closed ? 'yes' : 'no',
    ].map(csvEscape),
  );
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export type MapBounds = { minLat: number; maxLat: number; minLng: number; maxLng: number };

export function boundsFor(businesses: LocalBusiness[], pad = 0.02): MapBounds {
  if (businesses.length === 0) {
    return { minLat: 43.58, maxLat: 43.86, minLng: -79.66, maxLng: -79.14 };
  }
  const lats = businesses.map((b) => b.lat);
  const lngs = businesses.map((b) => b.lng);
  return {
    minLat: Math.min(...lats) - pad,
    maxLat: Math.max(...lats) + pad,
    minLng: Math.min(...lngs) - pad,
    maxLng: Math.max(...lngs) + pad,
  };
}

export function projectPoint(lat: number, lng: number, bounds: MapBounds, width: number, height: number): { x: number; y: number } {
  const xSpan = bounds.maxLng - bounds.minLng || 1;
  const ySpan = bounds.maxLat - bounds.minLat || 1;
  return {
    x: ((lng - bounds.minLng) / xSpan) * width,
    y: (1 - (lat - bounds.minLat) / ySpan) * height,
  };
}

export type SortKey = 'name' | 'rating' | 'liveAds' | 'replyRate' | 'mapsRank' | 'reviewCount';

export function sortBusinesses(businesses: LocalBusiness[], key: SortKey, dir: 'asc' | 'desc'): LocalBusiness[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...businesses].sort((a, b) => {
    const av = key === 'name' ? a.name : key === 'mapsRank' ? (a.mapsRank ?? 999) : a[key];
    const bv = key === 'name' ? b.name : key === 'mapsRank' ? (b.mapsRank ?? 999) : b[key];
    if (typeof av === 'string' && typeof bv === 'string') return av.localeCompare(bv) * sign;
    return ((av as number) - (bv as number)) * sign;
  });
}

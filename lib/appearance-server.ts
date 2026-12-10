/**
 * Server half of the appearance model (SPEC S00 FR-2, FR-15). Kept apart from
 * lib/appearance.ts because next/headers may only be imported by server code.
 *
 * Reading the cookie opts the caller into dynamic rendering. The root layout
 * reads it once for the <html> attributes; a page.tsx that forks trees reads it
 * again through `getAppearance()` (React dedupes nothing here, but the cost is
 * one header parse).
 */
import { cookies } from 'next/headers';
import { APPEARANCE_COOKIE, parseAppearanceCookie, resolveAppearance, type Appearance, type AppliedAppearance } from './appearance';

/**
 * The applied appearance as the server can know it: the cookie's three axes,
 * `system` rendered as dark (edge 4), and the Classic theme as the default
 * (localStorage is client-only; the head script corrects both before paint).
 */
export function getAppearance(): AppliedAppearance {
  return resolveAppearance(getStoredAppearance());
}

/** Next throws this from cookies() during static generation. It must propagate. */
export function isDynamicServerError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && 'digest' in err && (err as { digest?: unknown }).digest === 'DYNAMIC_SERVER_USAGE');
}

/**
 * The stored choice itself (Settings needs the stored mode, which may be
 * `system`, and the accent kept while the style is Classic).
 */
export function getStoredAppearance(): Appearance {
  let raw: string | undefined;
  try {
    raw = cookies().get(APPEARANCE_COOKIE)?.value;
  } catch (err) {
    // Swallowing this makes `next build` keep rendering the root layout, which
    // opens SQLite while static pages are generated (disk I/O error). Rethrow
    // so Next bails out to dynamic rendering. Any other throw is "no request"
    // (tests, scripts) and falls back to the default appearance.
    if (isDynamicServerError(err)) throw err;
    raw = undefined;
  }
  return parseAppearanceCookie(raw);
}

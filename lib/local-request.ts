import { isLoopbackHost, hostnameOf } from '@/lib/auth-gate';

/**
 * Local-only gate for routes that write the vault or proxy the 3D Brain.
 * The Host the client asked for must be loopback. An Origin header, when
 * present, must be the same host (and port) — a cross-origin browser is refused.
 * A missing Host falls back to the request URL, which is how the test harness
 * calls a route handler without a forged header.
 */
export function localRequestRefusal(request: Request): { status: 403; error: string } | null {
  const url = new URL(request.url);
  const hostHeader = request.headers.get('host');
  const effectiveHost = hostHeader?.trim() ? hostHeader : url.host;
  const hostname = hostnameOf(effectiveHost);
  if (!isLoopbackHost(hostname)) {
    return { status: 403, error: 'This endpoint only accepts requests from localhost.' };
  }

  const origin = request.headers.get('origin');
  if (origin === null) return null;

  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return { status: 403, error: 'Rejected a cross-origin request.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { status: 403, error: 'Rejected a cross-origin request.' };
  }
  if (!isLoopbackHost(parsed.hostname) || parsed.host.toLowerCase() !== effectiveHost.trim().toLowerCase()) {
    return { status: 403, error: 'Rejected a cross-origin request.' };
  }
  return null;
}

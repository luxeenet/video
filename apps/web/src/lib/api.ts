export function getServerApiBase(): string {
  return process.env.API_URL || 'http://127.0.0.1:4000';
}

export function getClientApiBase(): string {
  // Using relative /api/v1 via Next.js rewrite ensures cookies work seamlessly on the same origin
  return '';
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { isServer?: boolean; cookieHeader?: string } = {}
): Promise<T> {
  const { isServer, cookieHeader, headers, ...rest } = options;
  const base = isServer ? getServerApiBase() : getClientApiBase();
  const res = await fetch(`${base}${path}`, {
    ...rest,
    credentials: 'include',
    headers: {
      ...(rest.body && typeof rest.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      ...headers,
    },
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Request failed (${res.status})`;
    const err = new Error(msg) as Error & { code?: string; status?: number };
    err.code = data?.error?.code;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const BRAND_NAME = process.env.NEXT_PUBLIC_BRAND_NAME || 'KinoStream';
export const BRAND_TAGLINE =
  process.env.NEXT_PUBLIC_BRAND_TAGLINE || 'Independent Cinema & Documentaries on Demand';


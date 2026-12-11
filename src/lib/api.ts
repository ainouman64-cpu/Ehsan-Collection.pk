const CUSTOMER_TOKEN_KEY = 'ec_customer_token';
const LEGACY_ADMIN_TOKEN_KEY = 'ec_admin_token';

// Store admin bearer token strictly in JS memory (never in localStorage or sessionStorage);
// persistent reloads rely on the server-issued HttpOnly, Secure, SameSite=None, Partitioned cookie.
let inMemoryAdminToken: string | null = null;

function purgeLegacyAdminStorage(): void {
  try {
    localStorage.removeItem(LEGACY_ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(LEGACY_ADMIN_TOKEN_KEY);
  } catch {
    // ignore storage restriction
  }
}

purgeLegacyAdminStorage();

export function getCustomerToken(): string | null {
  try {
    return sessionStorage.getItem(CUSTOMER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setCustomerToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(CUSTOMER_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(CUSTOMER_TOKEN_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

export function getAdminToken(): string | null {
  return inMemoryAdminToken;
}

export function setAdminToken(token: string | null): void {
  inMemoryAdminToken = token;
  purgeLegacyAdminStorage();
}

function looksLikeHtml(text: string): boolean {
  const trimmed = text.trimStart().toLowerCase();
  return trimmed.startsWith('<!doctype') || trimmed.startsWith('<html');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { authMode?: 'none' | 'customer' | 'admin' } = {},
): Promise<T> {
  const { authMode = 'none', headers, ...rest } = options;
  const reqHeaders = new Headers(headers);
  reqHeaders.set('X-Requested-With', 'XMLHttpRequest');
  reqHeaders.set('Accept', 'application/json');
  if (!reqHeaders.has('Content-Type') && rest.body) {
    reqHeaders.set('Content-Type', 'application/json');
  }

  if (authMode === 'customer') {
    const token = getCustomerToken();
    if (token) reqHeaders.set('Authorization', `Bearer ${token}`);
  } else if (authMode === 'admin') {
    if (inMemoryAdminToken) {
      reqHeaders.set('Authorization', `Bearer ${inMemoryAdminToken}`);
    }
  }

  const method = (rest.method || 'GET').toUpperCase();
  const canRetryTransient =
    method === 'GET' ||
    path.startsWith('/api/admin/auth/') ||
    path.startsWith('/api/auth/');

  let res: Response | null = null;
  let rawText = '';
  const maxAttempts = canRetryTransient ? 3 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      res = await fetch(path, {
        ...rest,
        cache: 'no-store',
        credentials: 'same-origin',
        headers: reqHeaders,
      });
      rawText = await res.text();
    } catch (networkErr) {
      if (attempt < maxAttempts) {
        await sleep(1000 * attempt);
        continue;
      }
      throw new Error(
        networkErr instanceof Error && networkErr.message
          ? `Server connection interrupted (${networkErr.message}). Please try again.`
          : 'Unable to reach the server. Please try again in a moment.',
      );
    }

    const transientStatus = res.status === 502 || res.status === 503 || res.status === 504;
    const isHtml = looksLikeHtml(rawText);
    if ((transientStatus || isHtml) && attempt < maxAttempts) {
      await sleep(1100 * attempt);
      continue;
    }
    break;
  }

  if (!res) {
    throw new Error('Unable to reach the server. Please try again.');
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  let parsed: unknown = null;
  if (rawText.trim()) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (parsed === null && !contentType.includes('application/json')) {
    if (looksLikeHtml(rawText)) {
      throw new Error('Server is restarting or preview session refreshed. Please reload the page and try again.');
    }
    if (!res.ok) {
      throw new Error(`Request failed (${res.status})`);
    }
    throw new Error('Server did not return JSON. Please reload the page and try again.');
  }

  if (parsed === null) {
    if (!res.ok) {
      throw new Error(`Request failed (${res.status})`);
    }
    throw new Error('Empty or invalid JSON response from server.');
  }

  if (!res.ok) {
    throw new Error((parsed as { error?: string }).error || `Request failed (${res.status})`);
  }
  return parsed as T;
}

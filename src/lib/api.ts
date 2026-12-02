import { API_V1 } from './config';
import { clearAuth, loadTokens, saveTokens, tokenExpiry } from './storage';

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/** FastAPI errors come as {detail: string | [{msg}]}; some routes use {message}. */
function errorMessage(data: unknown, fallback: string): string {
  if (data && typeof data === 'object') {
    const d = data as { detail?: unknown; message?: unknown };
    if (typeof d.detail === 'string') return d.detail;
    if (Array.isArray(d.detail) && d.detail[0]?.msg) {
      return String(d.detail[0].msg).replace(/^Value error, /, '');
    }
    if (typeof d.message === 'string') return d.message;
  }
  return fallback;
}

async function request<T>(url: string, init: RequestInit, timeoutMs = 20000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: ctrl.signal });
  } catch {
    throw new ApiError('Network error. Check your internet and try again.', 0);
  } finally {
    clearTimeout(timer);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(errorMessage(data, `Request failed (${res.status})`), res.status);
  return data as T;
}

// ── Token refresh (one in flight at a time) ────────────────────────────────
type TokenResponse = { access_token: string; refresh_token: string; is_new_user?: boolean };

let refreshing: Promise<string | null> | null = null;
let onSessionExpired: (() => void) | null = null;
export const setSessionExpiredHandler = (fn: (() => void) | null) => { onSessionExpired = fn; };

async function doRefresh(): Promise<string | null> {
  const tokens = await loadTokens();
  if (!tokens?.refresh) return null;
  try {
    const data = await request<TokenResponse>(`${API_V1}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: tokens.refresh }),
    });
    await saveTokens(data.access_token, data.refresh_token);
    return data.access_token;
  } catch (e) {
    // Only a rejected refresh token ends the session; a network blip keeps it.
    if (e instanceof ApiError && e.status !== 0) {
      await clearAuth();
      onSessionExpired?.();
    }
    return null;
  }
}

export function refreshAccessToken() {
  refreshing ??= doRefresh().finally(() => { refreshing = null; });
  return refreshing;
}

/** Access token, refreshed first if it expires within a minute. */
export async function getValidAccessToken(): Promise<string | null> {
  const tokens = await loadTokens();
  if (!tokens) return null;
  const exp = tokenExpiry(tokens.access);
  if (exp && exp * 1000 - Date.now() < 60_000) return refreshAccessToken();
  return tokens.access;
}

type Opts = { method?: string; body?: unknown; auth?: boolean; timeoutMs?: number };

/** JSON call to the backend. `path` is relative to /api/api/v1 unless it starts with http. */
export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const url = path.startsWith('http') ? path : `${API_V1}${path}`;
  const build = (token: string | null): RequestInit => ({
    method: opts.method ?? (opts.body ? 'POST' : 'GET'),
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

  const token = opts.auth === false ? null : await getValidAccessToken();
  try {
    return await request<T>(url, build(token), opts.timeoutMs);
  } catch (e) {
    if (token && e instanceof ApiError && e.status === 401) {
      const fresh = await refreshAccessToken();
      if (fresh) return request<T>(url, build(fresh), opts.timeoutMs);
    }
    throw e;
  }
}

// ── Auth endpoints ─────────────────────────────────────────────────────────
export const authApi = {
  sendOtp: (mobile: string) => api<{ message: string }>('/auth/send-otp', { body: { mobile }, auth: false }),
  verifyOtp: (mobile: string, otp: string) =>
    api<TokenResponse>('/auth/verify-otp', { body: { mobile, otp }, auth: false }),
  me: () => api<UserProfile>('/auth/me'),
  /** Deletes the logged-in user's account; `otp` comes from send-otp to their own number */
  deleteAccount: (otp: string) => api<unknown>('/auth/account', { method: 'DELETE', body: { otp } }),
};

export type UserProfile = {
  id: number;
  mobile: string;
  name: string | null;
  email: string | null;
  tier: number;
  plan_name: string;
  expires_at: string | null;
};

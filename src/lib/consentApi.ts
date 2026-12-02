import { Platform } from 'react-native';
import { api } from './api';
import { kv } from './kv';

/**
 * Terms acceptance on the server (backend: /api/v1/users/consent).
 *   GET  → { accepted, marketing_opt_in }
 *   POST ← { terms_accepted, disclaimer_accepted, marketing_opt_in, platform }
 * An acceptance that could not be sent (no internet) waits on the phone as "pending" and is sent on
 * the next app open; while it waits, the consent card is not shown to that user.
 */

export type Consent = { accepted: boolean; marketing_opt_in: boolean };

const PENDING_KEY = 'consent_pending';
type Pending = { mobile: string; marketing: boolean };

/** Same user on login (10 digits) and in /auth/me ("91…"): compare the last 10 digits */
const norm = (mobile: string) => mobile.replace(/\D/g, '').slice(-10);

export const getConsent = () => api<Consent>('/users/consent', { timeoutMs: 10000 });

const postConsent = (marketing: boolean) =>
  api<unknown>('/users/consent', {
    body: { terms_accepted: true, disclaimer_accepted: true, marketing_opt_in: marketing, platform: Platform.OS },
    timeoutMs: 10000,
  });

function readPending(): Pending | null {
  try {
    const raw = kv.get(PENDING_KEY);
    return raw ? (JSON.parse(raw) as Pending) : null;
  } catch {
    return null;
  }
}

/** True while this user's acceptance is saved on the phone but not yet on the server */
export const hasPendingConsent = (mobile: string) => readPending()?.mobile === norm(mobile);

// One send at a time (login and the map screen can both try right after a login)
let sending: Promise<boolean> | null = null;

async function send(): Promise<boolean> {
  const p = readPending();
  if (!p) return true;
  try {
    await postConsent(p.marketing);
    if (readPending()?.mobile === p.mobile) kv.remove(PENDING_KEY);
    return true;
  } catch {
    return false; // stays pending; tried again on the next app open
  }
}

const sendPending = () => (sending ??= send().finally(() => { sending = null; }));

/**
 * Both required boxes ticked (login's Terms step or the map's consent card). Saved on the phone first, then sent.
 * Resolves true when the server has it, false when it will be sent later.
 */
export function acceptConsent(mobile: string, marketing: boolean): Promise<boolean> {
  kv.set(PENDING_KEY, JSON.stringify({ mobile: norm(mobile), marketing } satisfies Pending));
  return sendPending();
}

/** App open: send this user's waiting acceptance, if any. True when nothing is left waiting. */
export async function flushConsent(mobile: string): Promise<boolean> {
  if (!hasPendingConsent(mobile)) return true;
  return sendPending();
}

/** Logout: a waiting acceptance belongs to the old login and can no longer be sent */
export const clearConsentPending = () => kv.remove(PENDING_KEY);

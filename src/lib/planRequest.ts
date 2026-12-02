import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getValidAccessToken, refreshAccessToken } from './api';
import { notifySuccess } from './events';

/** Error codes the panels show: lock card for the first two, a plain message otherwise. */
export type PlanErrorCode = 'REQUIRES_PLAN' | 'FREE_TRIAL_EXPIRED' | 'DOWNLOAD_FAILED' | string;
export const isLockError = (e: unknown) => e === 'REQUIRES_PLAN' || e === 'FREE_TRIAL_EXPIRED';

const TRIAL_EXPIRED_DETAIL = 'Free trial expired. Please upgrade to continue.';

class PlanError extends Error {}

/** Authorized fetch; 402/403 become REQUIRES_PLAN / FREE_TRIAL_EXPIRED (same as the web panels). */
export async function planFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const send = async (token: string | null) =>
    fetch(url, {
      ...init,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers as Record<string, string> | undefined),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

  let res = await send(await getValidAccessToken());
  if (res.status === 401) {
    const fresh = await refreshAccessToken();
    if (fresh) res = await send(fresh);
  }
  if (res.status === 402 || res.status === 403) {
    const data = await res.json().catch(() => null);
    throw new PlanError(data?.detail === TRIAL_EXPIRED_DETAIL ? 'FREE_TRIAL_EXPIRED' : 'REQUIRES_PLAN');
  }
  if (!res.ok) throw new PlanError(`Server error: ${res.status}`);
  return res;
}

export async function planJson<T = any>(url: string, init: RequestInit = {}): Promise<T> {
  return (await planFetch(url, init)).json();
}

export const errorCode = (e: unknown): PlanErrorCode =>
  e instanceof Error ? e.message : 'DOWNLOAD_FAILED';

const MIME: Record<string, string> = {
  pdf: 'application/pdf',
  kml: 'application/vnd.google-earth.kml+xml',
  geojson: 'application/geo+json',
  json: 'application/json',
  png: 'image/png',
  jpg: 'image/jpeg',
};

const safeName = (name: string) => name.replace(/[\\/:*?"<>|\s]+/g, '_');

/**
 * POSTs `body`, saves the response to the cache folder and opens the share sheet
 * (Save to Files / Drive / WhatsApp…). Throws a PlanErrorCode on failure.
 */
export async function downloadAndShare(url: string, body: unknown, filename: string) {
  const res = await planFetch(url, { method: 'POST', body: JSON.stringify(body) });
  const bytes = new Uint8Array(await res.arrayBuffer());
  return saveAndShare(bytes, filename);
}

export async function saveAndShare(content: Uint8Array | string, filename: string) {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  const file = new File(Paths.cache, safeName(filename));
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: MIME[ext], dialogTitle: filename });
  }
  notifySuccess();
  return file.uri;
}

// ── Get report flow (map popup): saved into the app's Documents folder (visible in the Files app) ──

/** POSTs `body` and returns the response bytes; `signal` cancels the request. Throws a PlanErrorCode. */
export async function fetchFileBytes(url: string, body: unknown, signal?: AbortSignal) {
  const res = await planFetch(url, { method: 'POST', body: JSON.stringify(body), signal });
  return new Uint8Array(await res.arrayBuffer());
}

/** Writes the file into the app's cache folder (used when saving to Documents fails) */
export async function writeCacheFile(content: Uint8Array, filename: string) {
  const file = new File(Paths.cache, safeName(filename));
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  return file;
}

/** Where reports appear in the iPhone Files app (On My iPhone › PlotMitra) */
export const REPORTS_LABEL = 'Files › PlotMitra';

/**
 * Saves into the app's Documents folder, which the Files app shows as "On My iPhone › PlotMitra"
 * (UIFileSharingEnabled + LSSupportsOpeningDocumentsInPlace in app.json). A report with the same
 * name is replaced. Null if writing fails — the card then keeps the cache copy (Open / Share).
 */
export async function saveToReports(content: Uint8Array, filename: string): Promise<File | null> {
  try {
    const file = new File(Paths.document, safeName(filename));
    if (file.exists) file.delete();
    file.create();
    await file.write(content);
    return file;
  } catch {
    return null;
  }
}

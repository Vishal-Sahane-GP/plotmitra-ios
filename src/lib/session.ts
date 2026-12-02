import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Parcel } from './types';

// Snapshot of the map screen, so the app opens where the user left it even after Android
// killed it in the background (e.g. while sharing to WhatsApp). Logged-in users only.
// Not under the `pm_` prefix, so hydrateKv() doesn't load it into its flag cache.
const KEY = 'session_snapshot_v1';

/** Selected plot and open sheets come back only if the user left less than this long ago */
export const RESTORE_UI_MS = 30 * 60 * 1000;

export type SessionSnapshot = {
  savedAt?: number;
  camera?: { center: [number, number]; zoom: number; bearing: number };
  basemap?: string;
  visibility?: Record<string, boolean>;
  dpVisible?: boolean;
  opacity?: number;
  parcel?: Parcel | null;
  sheets?: { pdf: boolean; dpSheet: boolean; account: boolean; saved: boolean; legend: boolean };
};

let restored: SessionSnapshot = {};   // what was on disk at startup (read-only)
let current: SessionSnapshot = {};    // what gets written next
let timer: ReturnType<typeof setTimeout> | null = null;

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Read the snapshot once at startup (before the map mounts). */
export async function loadSession() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const s = raw ? (JSON.parse(raw) as SessionSnapshot) : {};
    const c = s.camera;
    if (c && !(Array.isArray(c.center) && isNum(c.center[0]) && isNum(c.center[1]) && isNum(c.zoom))) delete s.camera;
    restored = s;
    current = { ...s };
  } catch {
    restored = {};
    current = {};
  }
}

export const getRestoredSession = () => restored;
/** True when the saved plot / sheets are recent enough to bring back */
export const isSessionFresh = () => isNum(restored.savedAt) && Date.now() - restored.savedAt < RESTORE_UI_MS;

const NO_SHEETS = { pdf: false, dpSheet: false, account: false, saved: false, legend: false };
let sheetsTaken = false;
/** Open sheets to bring back on the map screen: once per app start, and only if fresh. */
export function takeRestoredSheets(): NonNullable<SessionSnapshot['sheets']> {
  if (sheetsTaken || !isSessionFresh() || !restored.sheets) return NO_SHEETS;
  sheetsTaken = true;
  const s = restored.sheets;
  return { pdf: !!s.pdf, dpSheet: !!s.dpSheet, account: !!s.account, saved: !!s.saved, legend: !!s.legend };
}

function write() {
  if (timer) { clearTimeout(timer); timer = null; }
  AsyncStorage.setItem(KEY, JSON.stringify(current)).catch(() => {});
}

/** Merge into the snapshot; written to disk a second after the last change. */
export function updateSession(patch: Partial<SessionSnapshot>) {
  current = { ...current, ...patch, savedAt: Date.now() };
  if (timer) clearTimeout(timer);
  timer = setTimeout(write, 1000);
}

/** Write now (the app is going to the background; JS timers may not run there). */
export function flushSession() {
  if (timer) write();
}

// Leaving the app (WhatsApp, home button): save right away, Android may kill the app afterwards
AppState.addEventListener('change', (s) => { if (s !== 'active') flushSession(); });

/** Logout / session ended / not logged in: forget everything. */
export function clearSession() {
  if (timer) { clearTimeout(timer); timer = null; }
  restored = {};
  current = {};
  AsyncStorage.removeItem(KEY).catch(() => {});
}

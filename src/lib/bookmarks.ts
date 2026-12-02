import { API_ROOT } from './config';
import { api } from './api';
import type { Parcel } from './types';

// Backend bookmarks with an in-memory cache (same as web utils/bookmarks.js)
export type Bookmark = {
  id: number;
  label: string;
  gut: string | null;
  village: string | null;
  taluka: string | null;
  district: string | null;
  village_en: string | null;
  taluka_en: string | null;
  district_en: string | null;
  lng: number | null;
  lat: number | null;
  zoom: number | null;
  created_at?: string;
};

let cache: Bookmark[] = [];
let loaded = false;
const listeners = new Set<(list: Bookmark[]) => void>();
const publish = () => listeners.forEach((l) => l(cache));

export const subscribeBookmarks = (fn: (list: Bookmark[]) => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};

const URL = `${API_ROOT}/bookmarks`;

function sameParcel(b: Bookmark, p: Parcel) {
  return (b.gut || null) === (p.gut || null)
    && (b.village || b.village_en || null) === (p.village || p.villageEn || null)
    && (b.taluka || b.taluka_en || null) === (p.taluka || p.talukaEn || null)
    && (b.district || b.district_en || null) === (p.district || p.districtEn || null);
}

export function defaultBookmarkName(p: Parcel | null) {
  if (!p) return '';
  const village = p.villageEn || p.village || 'Unknown';
  return p.gut ? `Gut ${p.gut} · ${village}` : village;
}

export const getCachedBookmarks = () => cache;
export const findBookmark = (p: Parcel | null) => (p ? cache.find((b) => sameParcel(b, p)) ?? null : null);
export const isBookmarked = (p: Parcel | null) => !!findBookmark(p);

export async function fetchBookmarks() {
  try {
    const data = await api<Bookmark[]>(URL);
    cache = Array.isArray(data) ? data : [];
    loaded = true;
    publish();
  } catch {
    // keep the last list
  }
  return cache;
}

export const prefetchBookmarks = () => (loaded ? Promise.resolve(cache) : fetchBookmarks());

export async function addBookmark(p: Parcel, zoom: number | null, name?: string) {
  const payload = {
    label: name?.trim() || defaultBookmarkName(p),
    gut: p.gut || null,
    village: p.village || null,
    taluka: p.taluka || null,
    district: p.district || null,
    village_en: p.villageEn || null,
    taluka_en: p.talukaEn || null,
    district_en: p.districtEn || null,
    lng: p.coordinates?.lng ?? null,
    lat: p.coordinates?.lat ?? null,
    zoom: zoom != null ? Math.round(zoom * 100) / 100 : 16,
  };
  try {
    const created = await api<Bookmark>(URL, { body: payload });
    const i = cache.findIndex((b) => b.id === created.id);
    cache = i >= 0 ? cache.map((b, j) => (j === i ? created : b)) : [created, ...cache];
    publish();
    return created;
  } catch {
    return null;
  }
}

export async function removeBookmark(id: number) {
  try {
    await api(`${URL}/${id}`, { method: 'DELETE' });
    cache = cache.filter((b) => b.id !== id);
    publish();
  } catch {
    // unchanged
  }
  return cache;
}

export async function renameBookmark(id: number, newName: string) {
  const label = newName.trim();
  if (!label) return cache;
  try {
    const updated = await api<Bookmark>(`${URL}/${id}`, { method: 'PATCH', body: { label } });
    cache = cache.map((b) => (b.id === updated.id ? updated : b));
    publish();
  } catch {
    // unchanged
  }
  return cache;
}

export async function toggleBookmark(p: Parcel, zoom: number | null, name?: string) {
  const existing = findBookmark(p);
  if (existing) {
    await removeBookmark(existing.id);
    return { saved: false, bookmark: null };
  }
  const created = await addBookmark(p, zoom, name);
  return { saved: !!created, bookmark: created };
}

export function clearBookmarkCache() {
  cache = [];
  loaded = false;
  publish();
}

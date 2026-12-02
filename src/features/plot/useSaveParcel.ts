import { useEffect, useState } from 'react';
import { defaultBookmarkName, isBookmarked, subscribeBookmarks, toggleBookmark } from '@/lib/bookmarks';
import { events, notifySuccess } from '@/lib/events';
import type { Parcel } from '@/lib/types';
import { useAuth } from '@/auth/AuthContext';
import { useMapState } from '@/map/MapContext';

/** Save / unsave the plot as a bookmark (login required) */
export function useSaveParcel(parcel: Parcel | null) {
  const { isLoggedIn } = useAuth();
  const { getZoom } = useMapState();
  const [saved, setSaved] = useState(() => isBookmarked(parcel));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSaved(isBookmarked(parcel));
    return subscribeBookmarks(() => setSaved(isBookmarked(parcel)));
  }, [parcel]);

  /** Saves (with `name`, default "Gut … village") or removes the bookmark */
  const toggle = async (name?: string) => {
    if (!isLoggedIn) { events.openLogin.emit(); return; }
    if (!parcel || saving) return;
    setSaving(true);
    const res = await toggleBookmark(parcel, getZoom() || 16, saved ? undefined : (name?.trim() || defaultBookmarkName(parcel)));
    setSaved(res.saved);
    setSaving(false);
    if (res.saved) notifySuccess();
  };
  return { saved, saving, toggle };
}

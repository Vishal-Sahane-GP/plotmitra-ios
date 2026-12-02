import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { MapPin, Search, UserRound, X } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import { Gradient } from '@/components/Gradient';
import { API_ROOT } from '@/lib/config';
import { events } from '@/lib/events';
import { fonts } from '@/lib/fonts';
import type { PlaceSelection } from '@/lib/types';
import { useLiveZoom } from '@/map/MapContext';
import { shadow } from '@/components/ui';

const API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '';
/** Each list in the dropdown shows at most this many */
const MAX_RESULTS = 5;
/** Villages shown when Google also has places, so the places stay in view without scrolling */
const MAX_VILLAGES_WITH_PLACES = 3;

// Village search on PlotMitra's own village boundaries (the villages drawn on the map), as the web
// app's Villagesearch.jsx. Shown above the Google places (user's choice, 2026-12-01).
type Village = {
  name: string;
  center: [number, number];
  bounds: [[number, number], [number, number]];
  properties?: { taluka?: string; district?: string };
};

/**
 * Readable reason for a failed Google request. REQUEST_DENIED is not only "API not enabled":
 * Google also sends it for a missing, wrong or restricted key.
 */
function googleError(status: string) {
  switch (status) {
    case 'NO_KEY': return 'Google search unavailable: API key missing';
    case 'REQUEST_DENIED': return 'Google search unavailable: API key rejected';
    case 'OVER_QUERY_LIMIT': return 'Google search limit reached, try again later';
    case 'INVALID_REQUEST': return 'Google search unavailable: invalid request';
    default: return `Google search unavailable (${status})`;
  }
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * True when the typed text names this village: the name starts with it ("kasar am" → Kasar Amboli),
 * one of its words does ("amboli"), or the text starts with the full name ("pirangut pune").
 * The backend also returns spelling look-alikes (pune → Punegaon is kept, kothrud → Kothrul is not).
 */
function isGoodMatch(name: string, typed: string) {
  const n = norm(name); const q = norm(typed);
  return n.startsWith(q) || n.split(' ').some((w) => w.startsWith(q)) || q.startsWith(`${n} `);
}

/** The typed text is this village's exact name (alone, or followed by more words) */
const isExactMatch = (name: string, typed: string) => {
  const n = norm(name); const q = norm(typed);
  return q === n || q.startsWith(`${n} `);
};

/** [] when nothing matches (the backend answers 404) or the request fails; Google results still show */
async function fetchVillages(q: string): Promise<Village[]> {
  try {
    const res = await fetch(`${API_ROOT}/search/village?q=${encodeURIComponent(q)}`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as Village[]).filter((v) => isGoodMatch(v.name, q)).slice(0, MAX_RESULTS) : [];
  } catch {
    return [];
  }
}
const EXCLUDE_STATES = ['Gujarat', 'Madhya Pradesh', 'Chhattisgarh', 'Telangana', 'Andhra Pradesh', 'Karnataka', 'Goa'];
// Bias results to Maharashtra (same bounds as the web app)
const MH_CENTER = '18.85,76.75';
const MH_RADIUS = 450000;

type Prediction = { place_id: string; structured_formatting: { main_text: string; secondary_text?: string } };

/** "18.5204, 73.8567" → [lng, lat] when it's inside India-ish ranges */
function parseCoords(q: string): [number, number] | null {
  const m = q.trim().match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  let a = parseFloat(m[1]); let b = parseFloat(m[2]);
  if (a > 60 && b < 40) [a, b] = [b, a];   // typed lng,lat
  return a >= 5 && a <= 40 && b >= 65 && b <= 100 ? [b, a] : null;
}

export function GoogleIcon({ size = 12 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <Path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <Path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <Path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </Svg>
  );
}

/** Purple→pink circle with the first letter of the user's name; a white user icon when there is no name */
function ProfileAvatar() {
  const { user } = useAuth();
  const letter = user?.name?.trim().charAt(0).toUpperCase();
  return (
    <>
      <Gradient />
      {letter ? <Text style={s.avatarText}>{letter}</Text> : <UserRound size={17} color="#fff" strokeWidth={2.4} />}
    </>
  );
}

/** Own component so only this badge re-renders while the map zooms */
function ZoomBadge() {
  const zoom = useLiveZoom();
  return <Text style={s.zoom}>z{zoom.toFixed(1)}</Text>;
}

export function PlacesSearch({ onSelect, onMenu, onClear }: {
  onSelect: (p: PlaceSelection) => void; onMenu: () => void;
  /** ✕ in the search bar */
  onClear?: () => void;
}) {
  const [query, setQuery] = useState('');
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [villages, setVillages] = useState<Village[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [selected, setSelected] = useState(false);
  // Search/Enter with several results closes the keyboard but keeps the list to pick from;
  // typing again, picking, clearing or tapping the map ends it
  const [keepOpen, setKeepOpen] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqId = useRef(0);
  const input = useRef<TextInputInstance>(null);

  useEffect(() => () => { if (debounce.current) clearTimeout(debounce.current); }, []);
  useEffect(() => events.mapTap.on(() => setKeepOpen(false)), []);

  const fetchPredictions = async (q: string, id: number) => {
    // No key in this build (EXPO_PUBLIC_GOOGLE_MAPS_API_KEY missing in .env / EAS): don't call Google at all
    if (!API_KEY) { setPredictions([]); setError(googleError('NO_KEY')); return; }
    try {
      const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(q)}`
        + `&components=country:in&location=${MH_CENTER}&radius=${MH_RADIUS}&key=${API_KEY}`;
      const data = await (await fetch(url)).json();
      if (id !== reqId.current) return;
      if (data.status === 'ZERO_RESULTS') { setPredictions([]); return; }
      if (data.status !== 'OK') {
        setPredictions([]);
        setError(googleError(data.status));
        return;
      }
      setPredictions((data.predictions as (Prediction & { description: string })[])
        .filter((p) => p.description.includes('Maharashtra') || !EXCLUDE_STATES.some((s) => p.description.includes(s)))
        .slice(0, MAX_RESULTS));
    } catch {
      if (id === reqId.current) setError('Network error');
    }
  };

  // Villages and Google places are asked at the same time; each list shows as soon as it arrives
  const search = async (q: string) => {
    const id = ++reqId.current;
    setLoading(true); setError(null);
    await Promise.all([
      fetchVillages(q).then((v) => { if (id === reqId.current) setVillages(v); }),
      fetchPredictions(q, id),
    ]);
    if (id === reqId.current) setLoading(false);
  };

  const change = (v: string) => {
    setQuery(v); setSelected(false); setError(null); setKeepOpen(false);
    if (debounce.current) clearTimeout(debounce.current);
    if (v.trim().length < 3 || parseCoords(v)) { reqId.current++; setPredictions([]); setVillages([]); setLoading(false); return; }
    debounce.current = setTimeout(() => search(v.trim()), 280);
  };

  const pickVillage = (v: Village) => {
    Keyboard.dismiss(); setKeepOpen(false);
    setQuery(v.name); setPredictions([]); setVillages([]); setSelected(true);
    onSelect({ name: v.name, center: v.center, bounds: v.bounds, properties: v.properties });
  };

  const pick = async (p: Prediction) => {
    const id = ++reqId.current; // also drops a search still running, so stop its spinner here
    setLoading(false);
    Keyboard.dismiss(); setKeepOpen(false);
    const name = p.structured_formatting.main_text;
    setQuery(name); setPredictions([]); setVillages([]); setSelected(true);
    try {
      const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${p.place_id}&fields=geometry,name&key=${API_KEY}`;
      const data = await (await fetch(url)).json();
      // Cleared or searched again while the place was loading
      if (id !== reqId.current) return;
      const g = data.result?.geometry;
      if (!g?.location) return;
      const vp = g.viewport;
      onSelect({
        name: data.result.name || name,
        center: [g.location.lng, g.location.lat],
        bounds: vp ? [[vp.southwest.lng, vp.southwest.lat], [vp.northeast.lng, vp.northeast.lat]] : null,
        properties: { taluka: '', district: p.structured_formatting.secondary_text?.split(',')[0]?.trim() || '' },
      });
    } catch { /* ignore */ }
  };

  const submit = () => {
    const c = parseCoords(query);
    if (c) { Keyboard.dismiss(); setSelected(true); onSelect({ name: 'Location', center: c, isCoordinate: true }); return; }
    // Enter picks the only result there is
    if (villages.length === 1 && predictions.length === 0) pickVillage(villages[0]);
    else if (predictions.length === 1 && villages.length === 0) pick(predictions[0]);
    else {
      // Several (or no) results: close the keyboard, keep the list so a result can be tapped
      if (villages.length > 0 || predictions.length > 0) setKeepOpen(true);
      Keyboard.dismiss();
    }
  };

  const clear = () => { onClear?.(); reqId.current++; setKeepOpen(false); setQuery(''); setPredictions([]); setVillages([]); setError(null); setLoading(false); input.current?.focus(); };
  const coords = parseCoords(query);
  const hasResults = villages.length > 0 || predictions.length > 0;
  const empty = focused && !selected && !loading && !error && !coords && query.trim().length >= 3 && !hasResults;
  // Villages lead only when the text is a village's exact name; otherwise Google places (cities, areas) lead.
  const villagesFirst = villages.some((v) => isExactMatch(v.name, query));
  const shownVillages = predictions.length > 0 ? villages.slice(0, MAX_VILLAGES_WITH_PLACES) : villages;
  // Full error card only when there is nothing else; with villages on screen, a one-line note
  const showError = !!error && villages.length === 0;
  const showDrop = (focused || keepOpen) && !selected && (hasResults || empty || showError || !!coords);

  const villageSection = shownVillages.length > 0 && (
    <View key="villages">
      <Text style={[s.count, !villagesFirst && predictions.length > 0 && s.countSep]}>Villages</Text>
      {shownVillages.map((v, i) => {
        const where = [v.properties?.taluka, v.properties?.district].filter(Boolean).join(' · ');
        return (
          <Pressable key={`${v.name}-${v.center.join(',')}`} onPress={() => pickVillage(v)} style={[s.item, i > 0 && s.itemSep]}>
            <View style={[s.pinBox, s.villageBox]}><MapPin size={17} color="#7c3aed" /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.main} numberOfLines={1}>{v.name}</Text>
              {!!where && <Text style={s.sub} numberOfLines={1}>{where}</Text>}
            </View>
          </Pressable>
        );
      })}
    </View>
  );

  const placesSection = (predictions.length > 0 || (!!error && villages.length > 0)) && (
    <View key="places">
      <Text style={[s.count, villagesFirst && shownVillages.length > 0 && s.countSep]}>Places</Text>
      {!!error && predictions.length === 0 && (
        <Text style={s.inlineError}>{error}</Text>
      )}
      {predictions.map((p, i) => (
        <Pressable key={p.place_id} onPress={() => pick(p)} style={[s.item, i > 0 && s.itemSep]}>
          <View style={s.pinBox}><MapPin size={17} color="#9CA3AF" /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.main} numberOfLines={1}>{p.structured_formatting.main_text}</Text>
            {!!p.structured_formatting.secondary_text && (
              <Text style={s.sub} numberOfLines={1}>{p.structured_formatting.secondary_text}</Text>
            )}
          </View>
        </Pressable>
      ))}
    </View>
  );

  return (
    <View>
      <View style={s.bar}>
        <Pressable onPress={onMenu} hitSlop={8} accessibilityLabel="My profile"
          style={({ pressed }) => [s.menu, !loading && s.avatar, pressed && { transform: [{ scale: 0.92 }] }]}>
          {loading ? <ActivityIndicator size="small" color="#3B82F6" /> : <ProfileAvatar />}
        </Pressable>
        <TextInput
          ref={input}
          value={query}
          onChangeText={change}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={submit}
          placeholder="Search Maharashtra..."
          placeholderTextColor="#9ca3af"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          style={s.input}
        />
        {!!query && (
          <Pressable onPress={clear} hitSlop={8} style={s.clear}><X size={12} color="#6b7280" strokeWidth={2.5} /></Pressable>
        )}
        <ZoomBadge />
      </View>

      {showDrop && (
        <View style={s.dropShadow}>
          {/* iPhone: shadow on this wrapper — the inner view clips its corners, which hides its own shadow */}
        <View style={s.drop}>
          {coords && (
            <Pressable onPress={submit} style={s.item}>
              <View style={s.pinBox}><MapPin size={17} color="#10b981" /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.main}>Go to coordinates</Text>
                <Text style={s.sub}>{coords[1].toFixed(6)}, {coords[0].toFixed(6)}</Text>
              </View>
            </Pressable>
          )}
          {hasResults && (
            <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled">
              {villagesFirst ? [villageSection, placesSection] : [placesSection, villageSection]}
            </ScrollView>
          )}
          {empty && (
            <View style={s.state}>
              <Search size={20} color="#9CA3AF" />
              <Text style={s.stateTitle}>No results found</Text>
              <Text style={s.sub}>Try a village, city, area, or landmark in Maharashtra</Text>
            </View>
          )}
          {showError && (
            <View style={s.state}>
              <Text style={[s.stateTitle, { color: '#dc2626' }]}>{error}</Text>
              <Text style={s.sub}>Try a village name, or coordinates like 18.52, 73.85</Text>
            </View>
          )}
        </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    height: 48, backgroundColor: '#fff', borderRadius: 16, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, gap: 10, ...shadow(6), borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)',
  },
  menu: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  avatar: {
    borderRadius: 15, overflow: 'hidden',
    boxShadow: '0px 3px 8px rgba(168,85,247,0.35)',
  },
  avatarText: { fontSize: 14, fontFamily: fonts.bold, color: '#fff', includeFontPadding: false },
  input: { flex: 1, fontSize: 16, color: '#374151', fontFamily: fonts.regular, paddingVertical: 0 },
  clear: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#e5e7eb', alignItems: 'center', justifyContent: 'center' },
  zoom: { fontSize: 10, fontFamily: 'monospace', fontWeight: '700', color: '#a855f7', backgroundColor: '#faf5ff', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' },
  dropShadow: { marginTop: 8, backgroundColor: '#fff', borderRadius: 16, ...shadow(10) },
  drop: { backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden' },
  count: { paddingHorizontal: 16, paddingVertical: 10, fontSize: 11, fontFamily: fonts.semibold, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 0.5 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  countSep: { borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  itemSep: { borderTopWidth: 1, borderTopColor: '#f9fafb' },
  pinBox: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#f3f4f6', alignItems: 'center', justifyContent: 'center' },
  villageBox: { backgroundColor: '#f5f3ff' },
  inlineError: { paddingHorizontal: 16, paddingBottom: 10, fontSize: 12, color: '#dc2626', fontFamily: fonts.regular },
  main: { fontSize: 14, fontFamily: fonts.semibold, color: '#111827' },
  sub: { fontSize: 12, color: '#9ca3af', fontFamily: fonts.regular, marginTop: 2 },
  state: { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 24, gap: 4 },
  stateTitle: { fontSize: 14, fontFamily: fonts.semibold, color: '#374151', marginTop: 6 },
});


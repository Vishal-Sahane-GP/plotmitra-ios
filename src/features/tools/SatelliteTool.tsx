import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Modal, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { Gradient } from '@/components/Gradient';
import { fonts } from '@/lib/fonts';
import { events } from '@/lib/events';
import { kv } from '@/lib/kv';
import { getValidAccessToken } from '@/lib/api';
import { isPlanActive } from '@/lib/plans';
import { useAuth } from '@/auth/AuthContext';
import { WAYBACK_CONFIG_URL } from '@/map/layers';
import { useMapState } from '@/map/MapContext';
import { shadow } from '@/components/ui';

// plotmitrafront SatelliteTool.jsx (mobile): date slider under the search bar, gate popup for login / trial

const CACHE_KEY = 'wayback_versions_cache_v2';
const CACHE_TTL_DAYS = 30;
const DEBOUNCE_MS = 700;

type Versions = { yearMap: Record<string, string>; years: string[] };

let versionsPromise: Promise<Versions> | null = null;
function loadVersions(): Promise<Versions> {
  try {
    const raw = kv.get(CACHE_KEY);
    if (raw) {
      const { yearMap, years, timestamp } = JSON.parse(raw);
      if ((Date.now() - timestamp) / 86_400_000 < CACHE_TTL_DAYS) return Promise.resolve({ yearMap, years });
    }
  } catch { /* refetch */ }
  versionsPromise ??= fetch(WAYBACK_CONFIG_URL).then((r) => r.json()).then((config: Record<string, { itemTitle?: string }>) => {
    const releases: { release: string; date: string }[] = [];
    Object.entries(config).forEach(([release, info]) => {
      const m = info.itemTitle?.match(/Wayback (\d{4}-\d{2}-\d{2})/);
      if (m) releases.push({ release, date: m[1] });
    });
    releases.sort((a, b) => a.date.localeCompare(b.date));
    const yearMap: Record<string, string> = {};
    releases.forEach((r) => { yearMap[r.date] = r.release; });
    const years = releases.map((r) => r.date);
    kv.set(CACHE_KEY, JSON.stringify({ yearMap, years, timestamp: Date.now() }));
    return { yearMap, years };
  }).finally(() => { versionsPromise = null; });
  return versionsPromise;
}

const fmtShort = (d: string) => { const [y, m] = d.split('-'); return m ? `${parseInt(m, 10)}/${y.slice(2)}` : d; };
const fmtFull = (d: string | null) => {
  if (!d) return '';
  const [y, m, day] = d.split('-').map((n) => parseInt(n, 10));
  return new Date(y, m - 1, day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

/** Historical satellite imagery (Esri Wayback) with a date slider */
export function SatelliteTool() {
  const m = useMapState();
  const insets = useSafeAreaInsets();
  const { isLoggedIn, user } = useAuth();
  const open = m.tool === 'satellite';
  const [versions, setVersions] = useState<Versions | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [access, setAccess] = useState<'checking' | 'ok' | 'expired' | null>(null);
  const [trackW, setTrackW] = useState(0);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { loadVersions().then(setVersions).catch(() => {}); }, []);

  // Basic/Pro skip the trial check; Free users are checked by the backend (5 free sessions)
  useEffect(() => {
    if (!open || !isLoggedIn) { setAccess(null); return; }
    if (isPlanActive(user)) { setAccess('ok'); return; }
    setAccess('checking');
    // Same rule as the web app: only 402 means the trial is used up; anything else lets the user in
    getValidAccessToken()
      .then((token) => fetch('https://plotmitra.geopulsea.com/api/api/satellite/check-access', {
        method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {},
      }))
      .then((res) => setAccess(res.status === 402 ? 'expired' : 'ok'))
      .catch(() => setAccess('ok'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isLoggedIn]);

  const apply = useCallback((date: string) => {
    if (!versions) return;
    const release = versions.yearMap[date];
    if (!release) return;
    m.setWaybackRelease(release);
    setLoaded(date);
  }, [versions, m]);

  // Open on the latest imagery
  useEffect(() => {
    if (!open || access !== 'ok' || !versions) return;
    const latest = versions.years[versions.years.length - 1];
    setSelected(latest);
    apply(latest);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, access, versions]);

  useEffect(() => {
    if (open) return;
    if (debounce.current) clearTimeout(debounce.current);
    m.setWaybackRelease(null);
    setLoaded(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const change = (date: string) => {
    setSelected(date);
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => apply(date), DEBOUNCE_MS);
  };

  const close = () => m.setTool('none');
  if (!open) return null;

  if (!isLoggedIn || access === 'expired') {
    // web GatePopup: centred card with a purple → pink → amber strip on top
    return (
      <Modal transparent animationType="fade" visible onRequestClose={close}>
        <Pressable style={s.backdrop} onPress={close}>
          {/* iPhone: shadow on this wrapper — the inner view clips its corners, which hides its own shadow */}
          <View style={s.gateShadow}>
          <Pressable style={s.gate} onPress={() => {}}>
            <View style={s.gateBar}><Gradient3 /></View>
            <View style={s.gateBody}>
              {!isLoggedIn ? (
                <>
                  <View style={s.gateIcon}>
                    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
                      <Path d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" stroke="#a855f7" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  </View>
                  <View style={{ alignItems: 'center' }}>
                    <Text style={s.gateTitle}>Login Required</Text>
                    <Text style={s.gateText}>Please login to access historical satellite imagery</Text>
                  </View>
                  <View style={{ alignSelf: 'stretch', gap: 8 }}>
                    <Pressable style={s.gateBtn} onPress={() => { close(); events.openLogin.emit(); }}>
                      <Gradient /><Text style={s.gateBtnText}>Login to Continue</Text>
                    </Pressable>
                    <Pressable onPress={close} style={{ paddingVertical: 8 }}><Text style={s.closeText}>Close</Text></Pressable>
                  </View>
                </>
              ) : (
                <>
                  <Wiggle><View style={s.crownBox}><Text style={{ fontSize: 30 }}>👑</Text></View></Wiggle>
                  <View style={{ alignItems: 'center' }}>
                    <Text style={s.gateTitle}>Free Trial Ended</Text>
                    <Text style={s.gateText}>You&apos;ve used your 5 free sessions. Upgrade to continue.</Text>
                  </View>
                  <View style={{ alignSelf: 'stretch', paddingHorizontal: 12, alignItems: 'center', gap: 8 }}>
                    <Pressable style={[s.gateBtn, { alignSelf: 'stretch' }]} onPress={() => events.openPayment.emit()}>
                      <Gradient from="#f59e0b" to="#d97706" /><Text style={s.gateBtnText}>Upgrade Plan 👑</Text>
                    </Pressable>
                    <Text style={s.gateNote}>Basic & Pro plans available</Text>
                  </View>
                  <Pressable onPress={close} style={{ alignSelf: 'stretch', paddingVertical: 8 }}><Text style={s.closeText}>Close</Text></Pressable>
                </>
              )}
            </View>
          </Pressable>
          </View>
        </Pressable>
      </Modal>
    );
  }

  const years = versions?.years ?? [];
  const idx = selected ? years.indexOf(selected) : -1;
  const pct = years.length > 1 && idx >= 0 ? idx / (years.length - 1) : 0;
  const fromX = (px: number) => {
    if (!years.length || trackW <= 0) return;
    const i = Math.round(Math.max(0, Math.min(1, px / trackW)) * (years.length - 1));
    if (years[i] !== selected) change(years[i]);
  };
  const loading = !!selected && loaded !== selected;
  // Date label rides above the pointer, kept inside the track at the ends
  const labelShift = pct < 0.1 ? 0 : pct > 0.9 ? -1 : -0.5;

  return (
    <View style={[s.wrap, { top: insets.top + 64 }]}>
      {access === 'checking' ? (
        <View style={[s.bar, { justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 16 }]}>
          <ActivityIndicator size="small" color="#3b82f6" />
          <Text style={s.checking}>Checking access…</Text>
        </View>
      ) : (
        <View style={s.bar}>
          <Pressable onPress={() => idx > 0 && change(years[idx - 1])} disabled={idx <= 0} hitSlop={8}
            style={[s.round, { backgroundColor: idx <= 0 ? 'transparent' : 'rgba(0,0,0,0.06)' }]}>
            <ChevronLeft size={14} color={idx <= 0 ? '#d1d5db' : '#374151'} strokeWidth={3} />
          </Pressable>
          <Text style={s.edge}>{fmtShort(years[0] ?? '2014-01-01')}</Text>
          <View style={{ flex: 1, paddingTop: 10, paddingBottom: 5 }}>
            <View style={s.track}
              onLayout={(e: LayoutChangeEvent) => setTrackW(e.nativeEvent.layout.width)}
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderTerminationRequest={() => false}
              onResponderGrant={(e) => fromX(e.nativeEvent.locationX)}
              onResponderMove={(e) => fromX(e.nativeEvent.locationX)}>
              <View style={s.rail} />
              <View style={[s.fill, { width: `${pct * 100}%` }]}><Gradient from="#1e40af" to="#3b82f6" horizontal /></View>
              {trackW > 0 && years.map((y, i) => (
                <View key={y} pointerEvents="none" style={[s.tick, {
                  left: (years.length > 1 ? i / (years.length - 1) : 0) * trackW,
                  backgroundColor: selected && y <= selected ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.15)',
                }]} />
              ))}
              <View pointerEvents="none" style={[s.pointer, { left: pct * trackW - 6 }]} />
            </View>
            {!!selected && trackW > 0 && (
              <BlinkLabel blink={loading} left={pct * trackW + labelShift * 90}>{fmtFull(selected)}</BlinkLabel>
            )}
          </View>
          <Text style={s.edge}>{fmtShort(years[years.length - 1] ?? '')}</Text>
          <Pressable onPress={() => idx < years.length - 1 && change(years[idx + 1])} disabled={idx >= years.length - 1} hitSlop={8}
            style={[s.round, { backgroundColor: idx >= years.length - 1 ? 'transparent' : 'rgba(0,0,0,0.06)' }]}>
            <ChevronRight size={14} color={idx >= years.length - 1 ? '#d1d5db' : '#374151'} strokeWidth={3} />
          </Pressable>
          <Pressable onPress={close} hitSlop={8} style={[s.round, { backgroundColor: 'rgba(0,0,0,0.06)' }]}>
            <X size={12} color="#9ca3af" strokeWidth={3} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

/** Purple → pink → amber strip (web: linear-gradient(90deg, #a855f7, #ec4899, #f59e0b)) */
function Gradient3() {
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ flex: 1, overflow: 'hidden' }}><Gradient from="#a855f7" to="#ec4899" horizontal /></View>
      <View style={{ flex: 1, overflow: 'hidden' }}><Gradient from="#ec4899" to="#f59e0b" horizontal /></View>
    </View>
  );
}

/** Crown box rocking -8° ↔ 8° every 2.5s */
function Wiggle({ children }: { children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 500, useNativeDriver: true }), Animated.delay(2000)]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.View style={{ transform: [{ rotate: v.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: ['-8deg', '8deg', '-8deg', '8deg', '0deg'] }) }] }}>
      {children}
    </Animated.View>
  );
}

/** Selected date above the pointer; fades in and out while the imagery is switching */
function BlinkLabel({ blink, left, children }: { blink: boolean; left: number; children: string }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!blink) { v.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1000, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [blink, v]);
  return (
    <Animated.Text numberOfLines={1}
      style={[s.date, { left, opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.2, 1] }) }]}>
      {children}
    </Animated.Text>
  );
}

const s = StyleSheet.create({
  // web mobile: absolute top 64px, left 14px, right 56px
  wrap: { position: 'absolute', left: 14, right: 56, zIndex: 40 },
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.95)', borderWidth: 1, borderColor: 'rgba(0,0,0,0.1)', elevation: 8,
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 4 },
  },
  checking: { fontSize: 11, color: '#6b7280', fontFamily: 'monospace' },
  round: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  edge: { fontSize: 11, color: '#9ca3af', fontFamily: 'monospace' },
  date: { position: 'absolute', top: -6, width: 90, fontSize: 10, color: '#1d4ed8', fontFamily: 'monospace', fontWeight: '700' },
  track: { height: 20, justifyContent: 'center' },
  rail: { position: 'absolute', left: 0, right: 0, height: 5, borderRadius: 999, backgroundColor: '#d1d5db' },
  fill: { position: 'absolute', left: 0, height: 5, borderRadius: 999, overflow: 'hidden' },
  tick: { position: 'absolute', width: 1, height: 5, marginLeft: -0.5 },
  // Downward triangle pointer
  pointer: {
    position: 'absolute', top: 0, width: 0, height: 0,
    borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 10,
    borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#1e40af',
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', alignItems: 'center', justifyContent: 'center' },
  gateShadow: { width: 288, backgroundColor: '#fff', borderRadius: 16, ...shadow(16) },
  gate: { width: 288, backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)' },
  gateBar: { height: 6 },
  gateBody: { padding: 24, alignItems: 'center', gap: 16 },
  gateIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#faf5ff', alignItems: 'center', justifyContent: 'center' },
  crownBox: { width: 56, height: 56, borderRadius: 16, backgroundColor: '#fefce8', alignItems: 'center', justifyContent: 'center' },
  gateTitle: { fontSize: 16, fontFamily: fonts.bold, color: '#1e293b' },
  gateText: { fontSize: 12, lineHeight: 19, color: '#94a3b8', textAlign: 'center', fontFamily: fonts.regular, marginTop: 6 },
  gateBtn: { overflow: 'hidden', borderRadius: 12, paddingVertical: 10, alignItems: 'center', elevation: 6 },
  gateBtnText: { fontSize: 14, fontFamily: fonts.bold, color: '#fff' },
  gateNote: { fontSize: 10, color: '#9ca3af', fontFamily: fonts.semibold },
  closeText: { fontSize: 12, color: '#9ca3af', fontFamily: fonts.semibold, textAlign: 'center' },
});

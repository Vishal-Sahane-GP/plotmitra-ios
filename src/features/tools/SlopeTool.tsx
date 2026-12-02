import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { bearing as turfBearing, distance as turfDistance, point } from '@turf/turf';
import Svg, { Path } from 'react-native-svg';
import { Mountain, X } from 'lucide-react-native';
import { Sheet } from '@/components/ui';
import { Gradient } from '@/components/Gradient';
import { fonts } from '@/lib/fonts';
import { events } from '@/lib/events';
import { errorCode, planJson } from '@/lib/planRequest';
import { useAuth } from '@/auth/AuthContext';
import { useMapState } from '@/map/MapContext';
import { LoginGate } from '@/features/insights/LandInsightsSheet';
import { ElevationChart } from './ElevationChart';

// plotmitrafront SlopeTool.jsx (mobile panel): elevation profile between two tapped points

type ProfilePoint = { lat: number; lng: number; distance: number; elevation: number };
type Profile = { points: ProfilePoint[]; total_distance: number; min_elevation: number; max_elevation: number };

const ratio = (pct: number) => (pct === 0 ? '1:∞' : `1:${Math.round(100 / Math.abs(pct))}`);
const fmtKm = (km: number) => (km < 1 ? `${(km * 1000).toFixed(0)} m` : `${km.toFixed(2)} km`);

export function SlopeTool() {
  const m = useMapState();
  const insets = useSafeAreaInsets();
  const { isLoggedIn } = useAuth();
  const open = m.tool === 'slope';
  const [pts, setPts] = useState<[number, number][]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [distKm, setDistKm] = useState(0);
  const [scrub, setScrub] = useState<number | null>(null);
  const ptsRef = useRef(pts);
  ptsRef.current = pts;

  const clear = () => { setPts([]); setProfile(null); setError(null); setLoading(false); setScrub(null); };

  useEffect(() => {
    if (!open) { clear(); m.setOverlay('slope', null); return; }
    return m.claimPress(({ lngLat }) => {
      // Two points already placed → start again with this tap
      const base = ptsRef.current.length >= 2 ? [] : ptsRef.current;
      if (ptsRef.current.length >= 2) { setProfile(null); setError(null); setScrub(null); }
      const next = [...base, lngLat];
      setPts(next);
      if (next.length === 2) fetchProfile(next);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const fetchProfile = async ([a, b]: [number, number][]) => {
    const km = turfDistance(point(a), point(b), { units: 'kilometers' });
    setDistKm(km);
    setLoading(true); setError(null); setProfile(null); setScrub(null);
    try {
      const n = km * 1000 <= 3000 ? 10 : 20;
      const data = await planJson<Profile>(
        `https://plotmitra.geopulsea.com/api/api/slope-analysis/profile?lat1=${a[1]}&lng1=${a[0]}&lat2=${b[1]}&lng2=${b[0]}&points=${n}`,
      );
      setProfile(data);
    } catch (e) {
      const code = errorCode(e);
      setError(code === 'Server error: 401' ? 'REQUIRES_LOGIN' : code);
    } finally {
      setLoading(false);
    }
  };

  // Map: picked points, dashed profile line, and the arrow that follows the chart
  useEffect(() => {
    if (!open) return;
    const line = profile ? profile.points.map((p) => [p.lng, p.lat] as [number, number]) : null;
    let arrow: { coord: [number, number]; bearing: number } | null = null;
    if (scrub != null && profile) {
      const ps = profile.points;
      const i = Math.min(scrub, ps.length - 1);
      const from = i < ps.length - 1 ? ps[i] : ps[Math.max(i - 1, 0)];
      const to = i < ps.length - 1 ? ps[i + 1] : ps[i];
      arrow = { coord: [ps[i].lng, ps[i].lat], bearing: turfBearing(point([from.lng, from.lat]), point([to.lng, to.lat])) };
    }
    m.setOverlay('slope', { color: '#ec4899', points: pts, line, dashed: true, arrow });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pts, profile, scrub, open]);

  const close = () => m.setTool('none');
  const upgrade = () => events.openPayment.emit();
  const login = () => { close(); events.openLogin.emit(); };

  const elevA = profile?.points[0]?.elevation;
  const elevB = profile?.points[profile.points.length - 1]?.elevation;
  const diff = elevA != null && elevB != null ? elevB - elevA : 0;
  const slope = profile ? (diff / profile.total_distance) * 100 : null;

  return (
    <Sheet visible={open} onClose={close} bottom={0} backdrop={false} maxHeight="60%" zIndex={60} elevation={20}
      style={{ borderTopLeftRadius: 16, borderTopRightRadius: 16, borderTopWidth: 1, borderColor: '#f3f4f6' }}>
      <View style={s.header}>
        <Gradient from="#ec4899" to="#a855f7" />
        <View style={s.headLeft}><Mountain size={16} color="#fff" /><Text style={s.headTitle}>Elevation Profile</Text></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {pts.length > 0 && (
            <Pressable onPress={clear} style={s.clear}><Text style={s.clearText}>Clear</Text></Pressable>
          )}
          <Pressable onPress={close} hitSlop={10} accessibilityLabel="Close"><X size={16} color="rgba(255,255,255,0.8)" /></Pressable>
        </View>
      </View>
      <ScrollView contentContainerStyle={[s.body, { paddingBottom: 16 + insets.bottom }]}>
        {!isLoggedIn ? (
          <LoginGate text="Please login to use elevation profile"
            items={['Elevation profile analysis', 'Slope percentage calculation', 'Elevation chart visualization']} onLogin={login} />
        ) : (
          <>
            {pts.length === 0 && <Text style={s.hint}>Click two points on the map to see elevation profile</Text>}
            {pts.length === 1 && <Text style={s.hintPink}>Select second point</Text>}
            {loading && (
              <View style={s.loading}><ActivityIndicator size="small" color="#ec4899" /><Text style={s.muted}>Fetching elevation...</Text></View>
            )}
            {!loading && profile && slope != null && profile.points.length > 0 && (
              <>
                <View style={s.stats}>
                  <Stat label="Distance"><Text style={s.statValue}>{fmtKm(distKm)}</Text></Stat>
                  <Stat label="Slope">
                    <Text style={s.statValue}><Text style={{ fontSize: 12 }}>{slope > 0 ? '⬆️' : '⬇️'}</Text>{Math.abs(slope).toFixed(1)}%</Text>
                    <Text style={s.ratio}>{ratio(Math.abs(slope))}</Text>
                  </Stat>
                  <Stat label="Elevation">
                    <Text style={s.elev}>{elevA}<Text style={s.arrow}> → </Text>{elevB}</Text>
                    <Text style={s.unit}>m</Text>
                  </Stat>
                  <Stat label="Change">
                    <Text style={[s.statValue, { color: diff > 0 ? '#16a34a' : diff < 0 ? '#dc2626' : '#4b5563' }]}>{diff > 0 ? '+' : ''}{diff.toFixed(0)}m</Text>
                  </Stat>
                </View>
                <ElevationChart data={profile.points.map((p) => ({ distance: p.distance, elevation: p.elevation }))} onScrub={setScrub} />
              </>
            )}
            {error && !loading && (
              error === 'REQUIRES_LOGIN' ? (
                <Notice icon={<LockIcon />} iconBg="#faf5ff" title="Login Required" text="Please login to use elevation profile">
                  <Pressable onPress={login} style={s.loginBtn}><Gradient /><Text style={s.loginText}>Login to Continue</Text></Pressable>
                </Notice>
              ) : error === 'FREE_TRIAL_EXPIRED' || error === 'REQUIRES_PLAN' ? (
                <Notice icon={<Text style={{ fontSize: 24 }}>👑</Text>} iconBg="#fefce8"
                  title={error === 'FREE_TRIAL_EXPIRED' ? 'Free Trial Ended' : 'Premium Feature'}
                  text={error === 'FREE_TRIAL_EXPIRED' ? "You've used your 5 free calculations. Upgrade to continue." : 'Upgrade to Basic plan to use elevation profile'}>
                  <View style={{ alignSelf: 'stretch', paddingHorizontal: 12, alignItems: 'center', gap: 8 }}>
                    <Pressable onPress={upgrade} style={s.upgradeBtn}>
                      <Gradient from="#f59e0b" to="#d97706" />
                      <Text style={s.upgradeText}>Upgrade Plan 👑</Text>
                    </Pressable>
                    <Text style={s.plansNote}>Basic & Pro plans available</Text>
                  </View>
                </Notice>
              ) : (
                <Notice icon={<Text style={{ fontSize: 20 }}>⚠️</Text>} iconBg="#fef2f2" title="Could not fetch elevation" text={error} />
              )
            )}
          </>
        )}
      </ScrollView>
    </Sheet>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={s.stat}>
      <Text style={s.statLabel}>{label}</Text>
      {children}
    </View>
  );
}

function Notice({ icon, iconBg, title, text, children }: { icon: ReactNode; iconBg: string; title: string; text: string; children?: ReactNode }) {
  return (
    <View style={s.notice}>
      <View style={[s.noticeIcon, { backgroundColor: iconBg }]}>{icon}</View>
      <View style={{ alignItems: 'center' }}>
        <Text style={s.noticeTitle}>{title}</Text>
        <Text style={s.noticeText}>{text}</Text>
      </View>
      {children}
    </View>
  );
}

const LockIcon = () => (
  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
    <Path d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" stroke="#a855f7" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, overflow: 'hidden' },
  headLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headTitle: { color: '#fff', fontSize: 14, fontFamily: fonts.bold },
  clear: { backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  clearText: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontFamily: fonts.semibold },
  body: { padding: 16 },
  hint: { textAlign: 'center', fontSize: 12, color: '#9ca3af', fontFamily: fonts.regular, paddingVertical: 16 },
  hintPink: { textAlign: 'center', fontSize: 12, color: '#ec4899', fontFamily: fonts.regular, paddingVertical: 8 },
  loading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16 },
  muted: { fontSize: 12, color: '#9ca3af', fontFamily: fonts.regular },
  stats: { flexDirection: 'row', gap: 6, marginBottom: 16 },
  stat: { flex: 1, backgroundColor: '#fdf2f8', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 4, alignItems: 'center' },
  statLabel: { fontSize: 8, color: '#f472b6', textTransform: 'uppercase', letterSpacing: 0.4, fontFamily: fonts.regular },
  statValue: { fontSize: 12, fontFamily: fonts.bold, color: '#1f2937' },
  ratio: { fontSize: 9, lineHeight: 11, color: '#db2777', fontFamily: 'monospace' },
  elev: { fontSize: 10, fontFamily: fonts.bold, color: '#1f2937' },
  arrow: { fontSize: 9, color: '#9ca3af', fontFamily: fonts.regular },
  unit: { fontSize: 9, color: '#6b7280', fontFamily: fonts.regular },
  notice: { alignItems: 'center', gap: 12, paddingVertical: 16 },
  noticeIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  noticeTitle: { fontSize: 14, fontFamily: fonts.semibold, color: '#334155' },
  noticeText: { fontSize: 12, color: '#94a3b8', textAlign: 'center', fontFamily: fonts.regular, marginTop: 4 },
  loginBtn: { overflow: 'hidden', borderRadius: 12, paddingHorizontal: 24, paddingVertical: 8 },
  loginText: { fontSize: 14, fontFamily: fonts.bold, color: '#fff' },
  upgradeBtn: { alignSelf: 'stretch', overflow: 'hidden', borderRadius: 12, paddingVertical: 10, alignItems: 'center' },
  upgradeText: { fontSize: 12, fontFamily: fonts.bold, color: '#fff' },
  plansNote: { fontSize: 10, color: '#9ca3af', fontFamily: fonts.semibold },
});

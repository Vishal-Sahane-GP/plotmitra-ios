import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Bookmark, Check, ChevronDown, Copy, Lightbulb, Share2, X } from 'lucide-react-native';
import { C, Sheet } from '@/components/ui';
import { Gradient } from '@/components/Gradient';
import Svg, { Circle as SvgCircle, Path } from 'react-native-svg';
import { defaultBookmarkName } from '@/lib/bookmarks';
import { isLockError } from '@/lib/planRequest';
import { fonts } from '@/lib/fonts';
import { events } from '@/lib/events';
import type { Parcel } from '@/lib/types';
import { useAuth } from '@/auth/AuthContext';
import { useMapState } from '@/map/MapContext';
import { ShareLocationCard } from '@/features/plot/ShareLocationCard';
import { useSaveParcel } from '@/features/plot/useSaveParcel';
import { ClassicOwners, ClassicRates, ClassicRisks, useZone } from './ClassicPanels';
import { parcelInfo, pointGeometry, type Geometry, type ParcelInfo } from './requests';
import { parseKml, type KmlFeature } from './kml';

type DrawMode = 'point' | 'line' | 'polygon' | null;

/** "Land Insights" (lightbulb tab): selected plot, uploaded KML, or a shape drawn on the map */
// Layout follows the web app's mobile panel (PdfPanel.jsx + ProKMLPanel.jsx): it slides up from the
// bottom of the screen over the nav bar, max 70% high.
export function LandInsightsSheet({ visible, onClose, onHeight }: {
  visible: boolean; onClose: () => void; onHeight?: (h: number) => void;
}) {
  const { isLoggedIn } = useAuth();
  const m = useMapState();
  const insets = useSafeAreaInsets();
  const parcel = m.selectedParcel;

  return (
    <Sheet visible={visible} onClose={onClose} bottom={0} maxHeight="70%" backdrop={false} zIndex={60} elevation={20} onHeight={onHeight} avoidKeyboard>
      <View style={s.handleWrap}><View style={s.handle} /></View>
      {/* Mobile header of the web panel: light purple bar with a lightbulb outline */}
      <View style={s.header}>
        <View style={s.headLeft}>
          <Lightbulb size={20} color="#374151" strokeWidth={2} />
          <Text style={s.headTitle}>Land Insights</Text>
        </View>
        <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close"><X size={20} color="#4b5563" /></Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12 + insets.bottom, gap: 12 }} keyboardShouldPersistTaps="handled">
        {!isLoggedIn ? (
          <LoginGate text="Please login to view land insights" items={['Owner Info', 'Ready Reckoner Rate', 'Affected Layer']}
            onLogin={() => { onClose(); events.openLogin.emit(); }} />
        ) : parcel ? <ParcelView parcel={parcel} /> : <ToolsView active={visible} />}
      </ScrollView>
    </Sheet>
  );
}

function Accordion({ title, icon, children }: { title: string; icon: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={s.acc}>
      <Pressable onPress={() => setOpen(!open)} style={({ pressed }) => [s.accHead, pressed && { backgroundColor: '#f3f4f6' }]}>
        <View style={s.accLeft}>
          <Text style={s.accIcon}>{icon}</Text>
          <Text style={s.accTitle}>{title}</Text>
        </View>
        <ChevronDown size={18} color="#9ca3af" style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>
      {open && <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}>{children}</View>}
    </View>
  );
}

/** Compact "🧭 ZONE · DP: PSP" card (web: KMLComponents/ZonePanel.jsx). Hidden when there is nothing to show. */
function ZoneCard({ geometry, onUpgrade }: { geometry: Geometry | null; onUpgrade: () => void }) {
  const { data, error, loading } = useZone(geometry);
  if (error) {
    if (!isLockError(error)) return null; // non-critical row: fail silently, like the web
    return (
      <View style={[s.zone, s.zoneLocked]}>
        <Text style={s.zoneLockedText}>🔒 Zone info locked</Text>
        <Pressable onPress={onUpgrade} style={s.zoneUpgrade}><Gradient /><Text style={s.zoneUpgradeText}>Upgrade</Text></Pressable>
      </View>
    );
  }
  if (loading) {
    return (
      <View style={[s.zone, s.zoneLoading]}>
        <ActivityIndicator size="small" color="#9333ea" />
        <Text style={s.zoneLoadingText}>Checking zone...</Text>
      </View>
    );
  }
  if (!data) return null;
  const rows: { label: string; value: string }[] = [];
  if (data.rp?.zone) rows.push({ label: 'RP', value: data.rp.zone });
  if (data.landuse?.zone) rows.push({ label: 'DP', value: data.landuse.zone });
  if (data.dproads?.zone) rows.push({ label: 'DP Road', value: data.dproads.zone });
  if (!rows.length) return null;
  return (
    <View style={s.zone}>
      <View style={s.zoneHead}>
        <Text style={{ fontSize: 16 }}>🧭</Text>
        <Text style={s.zoneLabel}>Zone</Text>
      </View>
      <View style={{ gap: 4, paddingHorizontal: 4 }}>
        {rows.map((r) => (
          <View key={r.label} style={s.zoneRow}>
            <Text style={s.zoneKey}>{r.label}:</Text>
            <Text style={s.zoneValue}>{r.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function InsightBlocks({ info, geometry, zone = true }: { info: ParcelInfo | null; geometry: Geometry | null; zone?: boolean }) {
  const upgrade = () => events.openPayment.emit();
  return (
    <View style={{ gap: 8 }}>
      {zone && <ZoneCard geometry={geometry} onUpgrade={upgrade} />}
      {/* Old (Play Store) look inside the accordions; the Insights page keeps the new panels */}
      <Accordion title="Owner Info" icon="👤"><ClassicOwners info={info} onUpgrade={upgrade} /></Accordion>
      <Accordion title="Ready Reckoner Rate" icon="📊"><ClassicRates info={info} onUpgrade={upgrade} /></Accordion>
      <Accordion title="Affected Layer" icon="🗂️"><ClassicRisks geometry={geometry} onUpgrade={upgrade} /></Accordion>
    </View>
  );
}

function ParcelView({ parcel }: { parcel: Parcel }) {
  const { saved, saving, toggle } = useSaveParcel(parcel);
  const [copied, setCopied] = useState(false);
  const [share, setShare] = useState(false);
  // Save asks for a name first (web: Bookmarks/BookmarkButton.jsx)
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  useEffect(() => setNaming(false), [parcel]);
  const confirmSave = async () => { await toggle(name); setNaming(false); };
  const c = parcel.coordinates;
  const geometry = useMemo(() => pointGeometry(c.lng, c.lat), [c.lng, c.lat]);
  const info = useMemo(() => parcelInfo(parcel), [parcel]);
  useEffect(() => setShare(false), [parcel]);

  const copy = async () => {
    await Clipboard.setStringAsync(`${c.lng.toFixed(6)}, ${c.lat.toFixed(6)}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <>
      {naming ? (
        <View style={s.nameBox}>
          <TextInput value={name} onChangeText={setName} placeholder="Bookmark name" placeholderTextColor="#9ca3af"
            autoFocus returnKeyType="done" onSubmitEditing={confirmSave} style={s.nameInput} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={confirmSave} disabled={saving} style={[s.nameBtn, { backgroundColor: C.purple }, saving && { opacity: 0.6 }]}>
              <Text style={[s.nameBtnText, { color: '#fff' }]}>{saving ? 'Saving...' : 'Save'}</Text>
            </Pressable>
            <Pressable onPress={() => setNaming(false)} disabled={saving} style={[s.nameBtn, s.nameCancel]}>
              <Text style={[s.nameBtnText, { color: '#6b7280' }]}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable onPress={() => { if (saved) toggle(); else { setName(defaultBookmarkName(parcel)); setNaming(true); } }}
          disabled={saving} style={({ pressed }) => [s.save, saved && s.saveOn, pressed && !saved && s.savePressed, saving && { opacity: 0.6 }]}>
          <Bookmark size={16} color={saved ? '#9333ea' : '#4b5563'} fill={saved ? '#9333ea' : 'none'} strokeWidth={2} />
          <Text style={[s.saveText, saved && { color: '#9333ea' }]}>{saving ? 'Saving...' : saved ? 'Saved' : 'Save Plot'}</Text>
        </Pressable>
      )}

      <View style={s.coordRow}>
        <Pressable onPress={copy} style={s.coordBtn}>
          <Text style={s.coord}>{c.lng.toFixed(6)}°, {c.lat.toFixed(6)}°</Text>
          {copied ? <Check size={14} color="#22c55e" /> : <Copy size={14} color="#cbd5e1" />}
        </Pressable>
        <Pressable onPress={() => setShare(!share)} style={[s.shareBtn, share && s.shareOn]}>
          <Share2 size={14} color={share ? '#9333ea' : '#475569'} />
          <Text style={[s.shareText, share && { color: '#9333ea' }]}>Share</Text>
        </Pressable>
      </View>

      {share &&<ShareLocationCard lat={c.lat} lng={c.lng} onClose={() => setShare(false)} />}
      <InsightBlocks info={info} geometry={geometry} />
    </>
  );
}

const centerOf = (pts: [number, number][]): [number, number] => {
  const lngs = pts.map((p) => p[0]); const lats = pts.map((p) => p[1]);
  return [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2];
};

function ToolsView({ active }: { active: boolean }) {
  const m = useMapState();
  const [tab, setTab] = useState<'kml' | 'draw'>('draw');
  // KML
  const [kml, setKml] = useState<{ name: string; features: KmlFeature[] } | null>(null);
  const [kmlInfo, setKmlInfo] = useState<ParcelInfo | null>(null);
  const [kmlError, setKmlError] = useState<string | null>(null);
  // Draw
  const [mode, setMode] = useState<DrawMode>('point');
  const [pts, setPts] = useState<[number, number][]>([]);
  const [shape, setShape] = useState<{ type: Exclude<DrawMode, null>; pts: [number, number][] } | null>(null);
  const [drawInfo, setDrawInfo] = useState<ParcelInfo | null>(null);
  const ptsRef = useRef(pts);
  ptsRef.current = pts;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const infoAt = async (lngLat: [number, number]) => {
    const point = await m.project(lngLat);
    if (!point) return null;
    const p = await m.parcelAt(point, lngLat);
    return p?.gut ? parcelInfo(p) : null;
  };

  // Opens on Draw on Map with the point tool ready; cleans up the map when the sheet closes
  useEffect(() => {
    if (active) { setTab('draw'); setMode('point'); return; }
    setMode(null); setPts([]); setShape(null); setDrawInfo(null);
    setKml(null); setKmlInfo(null);
    m.setOverlay('draw', null); m.setOverlay('kml', null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Drawing claims map taps
  useEffect(() => {
    if (!active || tab !== 'draw' || !mode) return;
    return m.claimPress(async ({ lngLat }) => {
      if (modeRef.current === 'point') {
        setShape({ type: 'point', pts: [lngLat] });
        setDrawInfo(await infoAt(lngLat));
      } else {
        setPts((p) => [...p, lngLat]);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, tab, mode]);

  // Draw overlay
  useEffect(() => {
    if (tab !== 'draw') { m.setOverlay('draw', null); return; }
    const color = (shape?.type ?? mode) === 'line' ? '#f97316' : (shape?.type ?? mode) === 'polygon' ? '#22c55e' : C.purple;
    const p = shape && shape.type !== 'point' ? shape.pts : shape?.pts ?? pts;
    const type = shape?.type ?? mode;
    m.setOverlay('draw', p.length ? {
      color, points: type === 'polygon' && shape ? [] : p, dashed: !shape,
      line: type !== 'point' && p.length >= 2 ? (type === 'polygon' && p.length >= 3 ? [...p, p[0]] : p) : null,
      polygon: type === 'polygon' && p.length >= 3 ? [...p, p[0]] : null,
    } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pts, shape, mode, tab]);

  const startMode = (next: DrawMode) => {
    setPts([]); setShape(null); setDrawInfo(null);
    setKml(null); setKmlInfo(null); m.setOverlay('kml', null);
    setMode(next);
  };

  const finish = async () => {
    const p = ptsRef.current;
    if (mode === 'line' && p.length < 2) return;
    if (mode === 'polygon' && p.length < 3) return;
    setShape({ type: mode!, pts: p });
    setMode(null); setPts([]);
    setDrawInfo(await infoAt(centerOf(p)));
  };

  const drawGeometry: Geometry | null = useMemo(() => {
    if (!shape) return null;
    if (shape.type === 'point') return pointGeometry(shape.pts[0][0], shape.pts[0][1]);
    if (shape.type === 'line') return { type: 'LineString', coordinates: shape.pts };
    return { type: 'Polygon', coordinates: [[...shape.pts, shape.pts[0]]] };
  }, [shape]);

  const kmlGeometry: Geometry | null = useMemo(() => {
    const f = kml?.features[0];
    if (!f) return null;
    return f.type === 'point' ? pointGeometry(f.lng, f.lat) : { type: 'Polygon', coordinates: [f.coords] };
  }, [kml]);

  const upload = async () => {
    setKmlError(null);
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/vnd.google-earth.kml+xml', 'text/xml', 'application/xml', '*/*'], copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    try {
      const text = await new File(asset.uri).text();
      const { features } = parseKml(text);
      if (!features.length) { setKmlError('No points or polygons found in this KML'); return; }
      setShape(null); setDrawInfo(null); setMode(null); setPts([]);
      setKml({ name: asset.name, features });
      setKmlInfo(null);
      const all = features.flatMap((f) => (f.type === 'point' ? [[f.lng, f.lat] as [number, number]] : f.coords));
      const lngs = all.map((p) => p[0]); const lats = all.map((p) => p[1]);
      m.setOverlay('kml', {
        color: C.purple,
        points: features.filter((f) => f.type === 'point').map((f) => [(f as any).lng, (f as any).lat] as [number, number]),
        polygon: (features.find((f) => f.type === 'polygon') as any)?.coords ?? null,
        line: (features.find((f) => f.type === 'polygon') as any)?.coords ?? null,
      });
      m.fitBounds([Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]);
      // Tiles at the new view need a moment to render before we can read the plot under the center
      setTimeout(async () => setKmlInfo(await infoAt(centerOf(all))), 1800);
    } catch {
      setKmlError('Could not read this file');
    }
  };

  const removeKml = () => { setKml(null); setKmlInfo(null); m.setOverlay('kml', null); };

  return (
    <>
      {/* web: ProKMLPanel tab switch — grey track, white active tab with purple text */}
      <View style={s.tabs}>
        {([['draw', '🗺️ Draw on Map'], ['kml', '📂 Upload KML']] as const).map(([id, label]) => (
          <Pressable key={id} onPress={() => { setTab(id); if (id === 'draw' && !mode && !shape) startMode('point'); if (id === 'kml') startMode(null); }}
            style={[s.tab, tab === id && s.tabOn]}>
            <Text style={[s.tabText, tab === id && { color: '#a21caf' }]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {tab === 'kml' ? (
        <>
          {!kml ? (
            <Pressable onPress={upload} style={({ pressed }) => [s.upload, pressed && { transform: [{ scale: 0.95 }], borderColor: '#c084fc' }]}>
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                <Path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" stroke="#a855f7" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
              <Text style={s.uploadText}>Click to Upload KML</Text>
            </Pressable>
          ) : (
            <View style={s.file}>
              <Text style={{ fontSize: 12 }}>📄</Text>
              <Text style={s.fileName} numberOfLines={1}>{kml.name}</Text>
              <Pressable onPress={upload} style={s.replace}><Text style={s.replaceText}>Replace</Text></Pressable>
              <Pressable onPress={removeKml} hitSlop={8} style={s.remove}><X size={12} color="#f87171" strokeWidth={2.5} /></Pressable>
            </View>
          )}
          {!!kmlError && <Text style={s.err}>{kmlError}</Text>}
          {kml ? <InsightBlocks info={kmlInfo} geometry={kmlGeometry} zone={false} /> : <Text style={s.hint}>No KML files uploaded yet</Text>}
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['point', 'line', 'polygon'] as const).map((id) => {
              const on = mode === id;
              const c = DRAW_COLORS[id];
              return (
                <Pressable key={id} onPress={() => startMode(on ? null : id)}
                  style={({ pressed }) => [s.draw, on
                    ? { borderStyle: 'solid', borderColor: c.activeBorder, backgroundColor: c.activeBg }
                    : { borderStyle: 'dashed', borderColor: c.border, backgroundColor: c.bg },
                    pressed && { transform: [{ scale: 0.95 }] }]}>
                  <DrawIcon kind={id} color={c.icon} />
                  <Text style={[s.drawText, { color: c.text }]}>{on ? 'Cancel' : id === 'point' ? 'Point' : id === 'line' ? 'Line' : 'Polygon'}</Text>
                </Pressable>
              );
            })}
          </View>
          {mode && (
            <View style={s.drawing}>
              <BlinkDot />
              <Text style={s.drawingText}>
                {mode === 'point' ? 'Click on map to place a point' : `Click to add points (${pts.length} added)`}
              </Text>
              {mode !== 'point' && pts.length >= 2 && (
                <Pressable onPress={finish} style={s.finish}><Gradient from="#9333ea" to="#ec4899" /><Text style={s.finishText}>Finish</Text></Pressable>
              )}
            </View>
          )}
          {shape && (
            <>
              <Text style={s.label}>Drawn Shape Data</Text>
              <InsightBlocks info={drawInfo} geometry={drawGeometry} />
            </>
          )}
          {!shape && <Text style={s.hint}>Select a draw tool above to begin</Text>}
        </>
      )}
    </>
  );
}

// web DrawButton colours (blue / orange / green)
const DRAW_COLORS = {
  point: { border: '#bfdbfe', bg: '#eff6ff', activeBorder: '#60a5fa', activeBg: '#dbeafe', text: '#2563eb', icon: '#3b82f6' },
  line: { border: '#fed7aa', bg: '#fff7ed', activeBorder: '#fb923c', activeBg: '#ffedd5', text: '#ea580c', icon: '#f97316' },
  polygon: { border: '#bbf7d0', bg: '#f0fdf4', activeBorder: '#4ade80', activeBg: '#dcfce7', text: '#16a34a', icon: '#22c55e' },
} as const;

function DrawIcon({ kind, color }: { kind: 'point' | 'line' | 'polygon'; color: string }) {
  const p = { stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      {kind === 'point' && (<>
        <Path {...p} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
        <Path {...p} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
      </>)}
      {kind === 'line' && (<>
        <Path {...p} d="M4 20L20 4" />
        <SvgCircle cx={4} cy={20} r={2} fill={color} />
        <SvgCircle cx={20} cy={4} r={2} fill={color} />
      </>)}
      {kind === 'polygon' && (
        <Path {...p} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
      )}
    </Svg>
  );
}

/** Purple dot pulsing 1 → 1.3 → 1 every second */
function BlinkDot() {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[s.blink, { transform: [{ scale: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.3, 1] }) }] }]} />;
}

/** web: "Login Required" block with a lock tile, green ticks and the gradient button */
export function LoginGate({ text, items, onLogin }: { text: string; items: string[]; onLogin: () => void }) {
  return (
    <View style={s.gate}>
      <View style={s.gateIcon}>
        <Svg width={32} height={32} viewBox="0 0 24 24" fill="none">
          <Path d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" stroke="#a855f7" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
      <View style={{ alignItems: 'center' }}>
        <Text style={s.gateTitle}>Login Required</Text>
        <Text style={s.gateText}>{text}</Text>
      </View>
      <View style={{ gap: 4 }}>
        {items.map((t) => (
          <View key={t} style={s.tickRow}><Text style={s.tickMark}>✓</Text><Text style={s.tick}>{t}</Text></View>
        ))}
      </View>
      <Pressable onPress={onLogin} style={({ pressed }) => [s.gateBtn, pressed && { opacity: 0.9 }]}>
        <Gradient />
        <Text style={s.gateBtnText}>Login to Continue</Text>
      </Pressable>
    </View>
  );
}


const s = StyleSheet.create({
  tickRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  tickMark: { fontSize: 12, color: '#22c55e', fontFamily: fonts.regular },
  gateBtn: { overflow: 'hidden', borderRadius: 12, paddingHorizontal: 24, paddingVertical: 10, elevation: 6 },
  gateBtnText: { fontSize: 14, fontFamily: fonts.bold, color: '#fff' },
  remove: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  blink: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#a855f7' },
  handleWrap: { alignItems: 'center', paddingVertical: 8 },
  handle: { width: 48, height: 6, borderRadius: 3, backgroundColor: '#d1d5db' },
  // The web header's border-b falls back to the text colour (Tailwind v4), hence the dark line
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12,
    backgroundColor: '#faf5ff', borderBottomWidth: 1, borderBottomColor: '#111827',
  },
  headLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headTitle: { fontSize: 18, fontFamily: fonts.bold, color: '#111827' },
  gate: { alignItems: 'center', gap: 16, paddingVertical: 32, paddingHorizontal: 16 },
  gateIcon: { width: 64, height: 64, borderRadius: 16, backgroundColor: '#faf5ff', alignItems: 'center', justifyContent: 'center' },
  gateTitle: { fontSize: 14, fontFamily: fonts.semibold, color: '#334155' },
  gateText: { fontSize: 12, color: '#94a3b8', fontFamily: fonts.regular, marginTop: 4 },
  tick: { fontSize: 12, color: '#4b5563', fontFamily: fonts.regular },
  acc: { borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 12, overflow: 'hidden', backgroundColor: '#fff' },
  accHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 12, backgroundColor: '#f9fafb' },
  accLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  accIcon: { fontSize: 16 },
  accTitle: { fontSize: 14, fontFamily: fonts.semibold, color: '#374151' },
  save: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 40, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', backgroundColor: '#fff' },
  savePressed: { borderColor: '#d8b4fe', backgroundColor: '#faf5ff' },
  saveOn: { backgroundColor: '#faf5ff', borderColor: '#e9d5ff' },
  saveText: { fontSize: 14, fontFamily: fonts.bold, color: '#4b5563' },
  nameBox: { gap: 8, padding: 8, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', backgroundColor: '#f9fafb' },
  nameInput: { height: 38, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderColor: '#e5e7eb', backgroundColor: '#fff', fontSize: 14, color: '#111827', fontFamily: fonts.regular },
  nameBtn: { flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  nameCancel: { borderWidth: 1, borderColor: '#e5e7eb', backgroundColor: '#fff' },
  nameBtnText: { fontSize: 12, fontFamily: fonts.bold },
  coordRow: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: '#f1f5f9', borderRadius: 12, paddingRight: 8, backgroundColor: '#fcfaff' },
  zone: { borderWidth: 1, borderColor: '#f1f5f9', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#fcfaff' },
  zoneHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  zoneLabel: { fontSize: 10, fontFamily: fonts.bold, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 2 },
  zoneRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  zoneKey: { fontSize: 10, lineHeight: 15, fontFamily: fonts.semibold, color: '#4b5563' },
  zoneValue: { flex: 1, fontSize: 11, lineHeight: 15, fontFamily: fonts.bold, color: '#9333ea' },
  zoneLocked: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  zoneLockedText: { fontSize: 12, fontFamily: fonts.semibold, color: '#374151' },
  zoneUpgrade: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 8, overflow: 'hidden' },
  zoneUpgradeText: { fontSize: 10, fontFamily: fonts.bold, color: '#fff' },
  zoneLoading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12 },
  zoneLoadingText: { fontSize: 12, color: '#9ca3af', fontFamily: fonts.regular },
  coordBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  coord: { flex: 1, fontSize: 12, fontFamily: 'monospace', color: '#475569' },
  shareBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#fff' },
  shareOn: { borderColor: '#c084fc', backgroundColor: '#faf5ff' },
  shareText: { fontSize: 12, fontFamily: fonts.bold, color: '#475569' },
  tabs: { flexDirection: 'row', backgroundColor: '#f3f4f6', borderRadius: 12, padding: 4, gap: 4 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  tabOn: { backgroundColor: '#fff', elevation: 2, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  tabText: { fontSize: 12, fontFamily: fonts.bold, color: '#6b7280' },
  upload: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10, borderRadius: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: '#e9d5ff', backgroundColor: '#faf5ff' },
  uploadText: { fontSize: 14, fontFamily: fonts.bold, color: '#a21caf' },
  file: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: '#f3e8ff', backgroundColor: '#faf5ff' },
  fileName: { flex: 1, fontSize: 11, fontFamily: fonts.semibold, color: '#374151' },
  replace: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: '#f3e8ff' },
  replaceText: { fontSize: 10, fontFamily: fonts.bold, color: '#9333ea' },
  err: { fontSize: 12, color: '#dc2626', fontFamily: fonts.semibold, textAlign: 'center' },
  hint: { fontSize: 12, color: '#9ca3af', textAlign: 'center', paddingVertical: 8, fontFamily: fonts.regular },
  draw: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12, borderWidth: 2 },
  drawText: { fontSize: 10, fontFamily: fonts.bold },
  drawing: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: 'rgba(168,85,247,0.08)', borderWidth: 1, borderColor: 'rgba(168,85,247,0.2)' },
  drawingText: { flex: 1, fontSize: 12, fontFamily: fonts.semibold, color: '#7e22ce' },
  finish: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, overflow: 'hidden', marginLeft: 8 },
  finishText: { color: '#fff', fontSize: 9, fontFamily: fonts.bold },
  label: { fontSize: 10, fontFamily: fonts.bold, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 1 },
});

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import * as Location from 'expo-location';
import { Check, History, Minus, Plus, RulerDimensionLine } from 'lucide-react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { Gradient } from '@/components/Gradient';
import { useAuth } from '@/auth/AuthContext';
import { fonts } from '@/lib/fonts';
import { useMapState, type Tool } from '@/map/MapContext';
import { shadow } from '@/components/ui';

// Map buttons laid out exactly like the Play Store app (plotmitrafront `version1`, MobileInterface.jsx +
// MeasureTool.jsx + MapLibre's controls). Positions are measured from the top / bottom of the safe area,
// as the web app's page starts below the status bar and ends above the gesture bar.
const POS = {
  basemap: 68,   // top-17
  measure: 115,  // 7.2rem
  satellite: 160, // 10rem (the web's Elevation profile button slot)
  bookmark: 208, // 13rem
  slider: 280,   // top-70
  compare: 416,  // 26rem
  chat: 144,     // bottom 9rem
  zoom: 66,      // MapLibre bottom-right group: 3.5rem + 10px margin
};

/** The Land Assistant chat button stays in the code but is not shown */
const SHOW_CHAT = false;

/** 42px round white button; `active` fills it with the purple → pink gradient */
function Fab({ top, bottom, onPress, active, label, children, horizontal, style }: {
  top?: number; bottom?: number; onPress: () => void; active?: boolean; label: string; children: ReactNode;
  horizontal?: boolean; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label}
      style={({ pressed }) => [s.fab, top != null && { top }, bottom != null && { bottom }, pressed && { transform: [{ scale: 0.9 }] }, style]}>
      {active && <Gradient horizontal={horizontal} to={horizontal ? '#db2777' : '#ec4899'} />}
      {children}
    </Pressable>
  );
}

const stroke = (on?: boolean) => (on ? '#fff' : '#374151');

export function MapControls({ top, bottom, onChat, onToolToggle, onSatellite, onLocated, onBookmarks }: {
  /** safe-area top / bottom */
  top: number; bottom: number;
  onChat: () => void; onToolToggle: (t: Tool) => void; onSatellite: () => void; onLocated: () => void; onBookmarks: () => void;
}) {
  const m = useMapState();
  const { isLoggedIn } = useAuth();
  const [basemapOpen, setBasemapOpen] = useState(false);
  const showDpControls = m.atPlotZoom && (m.dpVisible || m.visibility.rp);

  // "For Satellite Image 👉" — once, the first time a logged-in user reaches plot zoom (2s)
  const [satTip, setSatTip] = useState(false);
  const satTipShown = useRef(false);
  useEffect(() => {
    if (!isLoggedIn || !m.atPlotZoom || satTipShown.current) return;
    satTipShown.current = true;
    setSatTip(true);
    const t = setTimeout(() => setSatTip(false), 2000);
    return () => clearTimeout(t);
  }, [isLoggedIn, m.atPlotZoom]);

  // MapLibre GeolocateControl (top-right): jumps to the position, zoom capped at 8 (fitBoundsOptions.maxZoom)
  const locate = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return;
    onLocated();
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null)
      ?? await Location.getLastKnownPositionAsync();
    if (pos) m.flyTo([pos.coords.longitude, pos.coords.latitude], 8, 0);
  };

  const zoomBy = (d: number) => {
    const z = Math.max(0, Math.min(22, m.getZoom() + d));
    m.cameraRef.current?.zoomTo(z, { duration: 300 });
  };

  return (
    <>
      {/* Geolocate — square control at the top right, beside the search bar */}
      <Pressable onPress={locate} accessibilityLabel="Find my location"
        style={({ pressed }) => [s.ctrl, s.geolocate, { top: top + 16 }, pressed && { backgroundColor: '#f2f2f2' }]}>
        <Svg width={26} height={26} viewBox="0 0 20 20">
          <Path fill="#333" d="M10 4C9 4 9 5 9 5v.1A5 5 0 0 0 5.1 9H5s-1 0-1 1 1 1 1 1h.1A5 5 0 0 0 9 14.9v.1s0 1 1 1 1-1 1-1v-.1a5 5 0 0 0 3.9-3.9h.1s1 0 1-1-1-1-1-1h-.1A5 5 0 0 0 11 5.1V5s0-1-1-1m0 2.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 1 1 0-7" />
          <Circle cx={10} cy={10} r={2} fill="#333" />
        </Svg>
      </Pressable>

      <Fab top={top + POS.basemap} onPress={() => setBasemapOpen(!basemapOpen)} active={basemapOpen} horizontal label="Base map">
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
          <Path stroke={stroke(basemapOpen)} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
            d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
        </Svg>
      </Fab>

      <Fab top={top + POS.measure} onPress={() => onToolToggle('measure')} active={m.tool === 'measure'} label="Measure Distance & Area"
        style={m.tool !== 'measure' && s.fabBorder}>
        <RulerDimensionLine size={16} color={stroke(m.tool === 'measure')} strokeWidth={2} />
      </Fab>

      {/* Satellite history (was the nav bar's Satellite tab; took the Elevation profile button's place) */}
      <Fab top={top + POS.satellite} onPress={onSatellite} active={m.tool === 'satellite'} label="Satellite">
        <History size={20} color={stroke(m.tool === 'satellite')} strokeWidth={2} />
      </Fab>

      <Fab top={top + POS.bookmark} onPress={onBookmarks} label="My Bookmarks">
        <PulsingBookmark />
      </Fab>

      {showDpControls && <OpacitySlider top={top + POS.slider} />}

      {showDpControls && (
        <Fab top={top + POS.compare} onPress={() => onToolToggle('compare')} active={m.tool === 'compare'} label="Compare">
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
            <Path d="M7 16l-4-4 4-4" stroke={m.tool === 'compare' ? '#fff' : '#1f2937'} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            <Path d="M17 8l4 4-4 4" stroke={m.tool === 'compare' ? '#fff' : '#1f2937'} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            <Line x1="3" y1="12" x2="21" y2="12" stroke={m.tool === 'compare' ? 'rgba(255,255,255,0.7)' : '#1f2937'} strokeWidth={2} strokeDasharray="3 2.5" strokeLinecap="round" />
          </Svg>
        </Fab>
      )}

      {/* Land Assistant chat: hidden for now (user's choice); set SHOW_CHAT to true to bring it back */}
      {SHOW_CHAT && (
        <Fab bottom={bottom + POS.chat} onPress={onChat} label="Land Assistant">
          <ChatIcon />
        </Fab>
      )}

      {/* MapLibre NavigationControl (compass hidden by the web CSS) */}
      <View style={[s.ctrl, s.zoom, { bottom: bottom + POS.zoom }]}>
        <Pressable onPress={() => zoomBy(1)} accessibilityLabel="Zoom in" style={({ pressed }) => [s.zoomBtn, pressed && s.zoomPressed]}>
          <Plus size={20} color="#333" strokeWidth={2.5} />
        </Pressable>
        <View style={s.zoomDivider} />
        <Pressable onPress={() => zoomBy(-1)} accessibilityLabel="Zoom out" style={({ pressed }) => [s.zoomBtn, pressed && s.zoomPressed]}>
          <Minus size={20} color="#333" strokeWidth={2.5} />
        </Pressable>
      </View>

      {satTip && !basemapOpen && <SatelliteTip top={top + 72} />}

      {basemapOpen && (
        <>
          <Pressable style={[StyleSheet.absoluteFill, { zIndex: 40 }]} onPress={() => setBasemapOpen(false)} />
          <View style={[s.basemap, { top: top + 72 }]}>
            {/* Tail pointing at the button */}
            <View style={s.tail} />
            <Text style={s.basemapTitle}>Base Map</Text>
            {([['osm', '🗺️', 'Topo'], ['satellite', '🛰️', 'Satellite']] as const).map(([k, e, l]) => {
              const on = m.basemap === k;
              return (
                <Pressable key={k} onPress={() => { m.setBasemap(k); setBasemapOpen(false); }} style={[s.option, on && s.optionOn]}>
                  <Text style={{ fontSize: 16 }}>{e}</Text>
                  <Text style={[s.optionText, on && { color: '#1d4ed8' }]}>{l}</Text>
                  {on && <Check size={12} color="#3b82f6" strokeWidth={3} style={{ marginLeft: 'auto' }} />}
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </>
  );
}

/** Bookmark outline, scaling 1 → 1.25 → 1 every 1.5s */
function PulsingBookmark() {
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(scale, { toValue: 1.25, duration: 750, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [scale]);
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path stroke="#374151" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
      </Svg>
    </Animated.View>
  );
}

/** Chat bubble with three typing dots bouncing in turn */
function ChatIcon() {
  const [dots] = useState(() => [0, 1, 2].map(() => new Animated.Value(0)));
  useEffect(() => {
    const loops = dots.map((v, i) => Animated.loop(Animated.sequence([
      Animated.delay(i * 200),
      Animated.timing(v, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.delay((2 - i) * 200),
    ])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [dots]);
  return (
    <View style={{ width: 20, height: 20 }}>
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path stroke="#374151" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
          d="M21 12c0 4.418-4.03 8-9 8a9.8 9.8 0 01-4-.84L3 20l1.06-3.18A7.6 7.6 0 013 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
      </Svg>
      {dots.map((v, i) => (
        <Animated.View key={i} style={[s.dot, {
          left: (8 + i * 4) * (20 / 24) - 1,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
          transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -1.25] }) }],
        }]} />
      ))}
    </View>
  );
}

function SatelliteTip({ top }: { top: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [t]);
  return (
    <View pointerEvents="none" style={[s.satTip, { top }]}>
      <Text style={s.satTipText}>For Satellite Image</Text>
      <Animated.Text style={{ fontSize: 13, transform: [{ translateX: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 6, 0] }) }] }}>👉</Animated.Text>
    </View>
  );
}

/**
 * Vertical 0–100 slider for DP / RP opacity (web: top-70 right-2), redesigned on the user's request
 * (2026-11-30): a slim white capsule centred under the round buttons, % on top, thin rail, round knob.
 */
const TRACK_H = 92;
const KNOB = 14;
function OpacitySlider({ top }: { top: number }) {
  const m = useMapState();
  // The knob's centre runs from KNOB/2 to TRACK_H - KNOB/2, so it never leaves the capsule
  const run = TRACK_H - KNOB;
  const set = (y: number) => m.setOpacity(Math.round(Math.max(0, Math.min(1, 1 - (y - KNOB / 2) / run)) * 20) / 20);
  return (
    <View style={[s.slider, { top }]}>
      <Text style={s.sliderValue}>{Math.round(m.opacity * 100)}</Text>
      <View
        style={s.track}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => set(e.nativeEvent.locationY)}
        onResponderMove={(e) => set(e.nativeEvent.locationY)}
      >
        <View pointerEvents="none" style={s.rail} />
        <View pointerEvents="none" style={[s.fill, { height: KNOB / 2 + m.opacity * run }]} />
        <View pointerEvents="none" style={[s.knob, { bottom: m.opacity * run }]} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  fab: {
    position: 'absolute', right: 8, zIndex: 40, width: 42, height: 42, borderRadius: 21, overflow: 'hidden',
    backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', elevation: 8,
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 10 },
  },
  fabBorder: { borderWidth: 1, borderColor: '#e5e7eb' },
  dot: { position: 'absolute', top: 12 * (20 / 24) - 1, width: 2, height: 2, borderRadius: 1, backgroundColor: '#374151' },
  // MapLibre control group look: white, 8px corners, 2px faint outline
  ctrl: {
    position: 'absolute', right: 10, zIndex: 40, backgroundColor: '#fff', borderRadius: 8,
    borderWidth: 2, borderColor: 'rgba(0,0,0,0.1)', overflow: 'hidden',
  },
  geolocate: { width: 42, height: 44, alignItems: 'center', justifyContent: 'center' },
  zoom: { width: 36 + 4 },
  zoomBtn: { height: 36, alignItems: 'center', justifyContent: 'center' },
  zoomPressed: { backgroundColor: '#f2f2f2' },
  zoomDivider: { height: 1, backgroundColor: '#ddd' },
  satTip: {
    position: 'absolute', right: 52, zIndex: 50, flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#fff', borderRadius: 12, paddingVertical: 4, paddingLeft: 16, paddingRight: 12,
    borderWidth: 1, borderColor: '#bfdbfe', ...shadow(10),
  },
  satTipText: { fontSize: 11, fontFamily: fonts.bold, color: '#1d4ed8' },
  basemap: {
    position: 'absolute', right: 54, zIndex: 50, backgroundColor: '#fff', borderRadius: 12, padding: 8, gap: 6,
    minWidth: 130, ...shadow(10), borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)',
  },
  tail: {
    position: 'absolute', top: 12, right: -7, width: 0, height: 0,
    borderTopWidth: 7, borderBottomWidth: 7, borderLeftWidth: 7,
    borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: '#fff',
  },
  basemapTitle: { fontSize: 10, fontFamily: fonts.bold, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 0.25, paddingHorizontal: 4, paddingBottom: 2 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: '#f3f4f6', backgroundColor: '#fff' },
  optionOn: { borderColor: '#3b82f6', backgroundColor: '#eff6ff' },
  optionText: { fontSize: 12, fontFamily: fonts.semibold, color: '#374151' },
  // 32 wide, centred under the 42px buttons (right 8 + 5)
  slider: {
    position: 'absolute', right: 13, zIndex: 40, width: 32, alignItems: 'center', gap: 4,
    paddingTop: 8, paddingBottom: 6, borderRadius: 16, backgroundColor: '#fff',
    borderWidth: 1, borderColor: '#e5e7eb', elevation: 6,
    shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 4 },
  },
  sliderValue: { fontSize: 10, fontFamily: fonts.bold, color: '#2563eb', includeFontPadding: false },
  track: { height: TRACK_H, width: 32, alignItems: 'center' },
  rail: { position: 'absolute', top: KNOB / 2, bottom: KNOB / 2, width: 4, borderRadius: 2, backgroundColor: '#e5e7eb' },
  fill: { position: 'absolute', bottom: 0, width: 4, borderRadius: 2, backgroundColor: '#3b82f6' },
  knob: {
    position: 'absolute', width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: '#fff',
    borderWidth: 2.5, borderColor: '#2563eb', ...shadow(2),
  },
});

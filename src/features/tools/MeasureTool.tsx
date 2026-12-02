import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { area as turfArea, distance as turfDistance, point, polygon } from '@turf/turf';
import Svg, { Path } from 'react-native-svg';
import { RulerDimensionLine, X } from 'lucide-react-native';
import { Sheet } from '@/components/ui';
import { Gradient } from '@/components/Gradient';
import { fonts } from '@/lib/fonts';
import { useMapState } from '@/map/MapContext';

// plotmitrafront MeasureTool.jsx (mobile panel): tap points, Finish closes the shape

const fmtDistance = (km: number) => (km < 1 ? `${(km * 1000).toFixed(1)} m` : `${km.toFixed(3)} km`);
const fmtArea = (m2: number) => (m2 < 1_000_000 ? `${m2.toFixed(1)} m²` : `${(m2 / 1_000_000).toFixed(3)} km²`);

export function MeasureTool() {
  const m = useMapState();
  const insets = useSafeAreaInsets();
  const open = m.tool === 'measure';
  const [points, setPoints] = useState<[number, number][]>([]);
  const [finished, setFinished] = useState(false);
  const finishedRef = useRef(false);
  finishedRef.current = finished;

  const pointsRef = useRef(points);
  pointsRef.current = points;

  // web: a tap adds a point after 250ms; a second tap within that time is a double tap → Finish (3+ points)
  useEffect(() => {
    if (!open) { setPoints([]); setFinished(false); m.setOverlay('measure', null); return; }
    let pending: ReturnType<typeof setTimeout> | null = null;
    const release = m.claimPress(({ lngLat }) => {
      if (finishedRef.current) return;
      if (pending) {
        clearTimeout(pending); pending = null;
        if (pointsRef.current.length >= 3) setFinished(true);
        return;
      }
      pending = setTimeout(() => { pending = null; setPoints((p) => [...p, lngLat]); }, 250);
    });
    return () => { if (pending) clearTimeout(pending); release(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const { distance, area } = useMemo(() => {
    let d = 0;
    for (let i = 0; i < points.length - 1; i++) d += turfDistance(point(points[i]), point(points[i + 1]), { units: 'kilometers' });
    const a = points.length >= 3 ? turfArea(polygon([[...points, points[0]]])) : null;
    return { distance: d, area: a };
  }, [points]);

  useEffect(() => {
    if (!open) return;
    m.setOverlay('measure', {
      color: '#a855f7',
      points,
      dashed: true,
      line: points.length >= 2 ? (finished ? [...points, points[0]] : points) : null,
      polygon: points.length >= 3 ? [...points, points[0]] : null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, finished, open]);

  const close = () => m.setTool('none');
  const clear = () => { setPoints([]); setFinished(false); };
  const canFinish = points.length >= 3 && !finished;

  return (
    <Sheet visible={open} onClose={close} bottom={0} backdrop={false} zIndex={60} elevation={20}
      style={{ borderTopLeftRadius: 16, borderTopRightRadius: 16, borderTopWidth: 1, borderColor: '#f3f4f6' }}>
      <View style={s.header}>
        <Gradient />
        <View style={s.headLeft}><RulerDimensionLine size={16} color="#fff" /><Text style={s.headTitle}>Measure Tool</Text></View>
        <Pressable onPress={close} hitSlop={10} accessibilityLabel="Close"><X size={16} color="rgba(255,255,255,0.8)" strokeWidth={2.2} /></Pressable>
      </View>
      <View style={[s.body, { paddingBottom: 16 + insets.bottom }]}>
        {points.length === 0 && <Text style={s.hint}>Click on the map to add points</Text>}
        {canFinish && <BlinkText>Double click or tap ✓ to finish</BlinkText>}
        {points.length > 0 && (
          <View style={s.rowBetween}>
            <Text style={s.label}>Points added</Text>
            <Text style={s.count}>{points.length}</Text>
          </View>
        )}
        {distance > 0 && <Stat label="Distance" icon="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" value={fmtDistance(distance)} />}
        {area != null && area > 0 && points.length >= 3 && (
          <Stat label="Area" icon="M4 5a1 1 0 011-1h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5z" value={fmtArea(area)} />
        )}
        <View style={{ flexDirection: 'row', gap: 8, paddingTop: 4 }}>
          {points.length > 0 && (
            <Pressable onPress={clear} style={({ pressed }) => [s.btn, s.clear, pressed && { backgroundColor: '#f3e8ff' }]}>
              <Text style={[s.btnText, { color: '#9333ea' }]}>Clear</Text>
            </Pressable>
          )}
          <Pressable onPress={() => setFinished(true)} disabled={!canFinish}
            style={[s.btn, !canFinish && { backgroundColor: '#f3f4f6' }]}>
            {canFinish && <Gradient />}
            <Text style={[s.btnText, { color: canFinish ? '#fff' : '#9ca3af' }]}>{finished ? 'Finished ✓' : 'Finish'}</Text>
          </Pressable>
        </View>
      </View>
    </Sheet>
  );
}

/** Text fading 1 → 0.4 → 1 every 1.5s */
function BlinkText({ children }: { children: string }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1500, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.Text style={[s.hintStrong, { opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.4, 1] }) }]}>{children}</Animated.Text>;
}

/** Bordered box with its label sitting on the top border */
function Stat({ label, icon, value }: { label: string; icon: string; value: string }) {
  return (
    <View style={s.stat}>
      <View style={s.statLabelWrap}>
        <Svg width={10} height={10} viewBox="0 0 24 24" fill="none">
          <Path d={icon} stroke="#9333ea" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
        <Text style={s.statLabel}>{label}</Text>
      </View>
      <Text style={s.statValue}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, overflow: 'hidden' },
  headLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headTitle: { color: '#fff', fontSize: 14, fontFamily: fonts.bold },
  body: { padding: 16, gap: 12 },
  hint: { textAlign: 'center', fontSize: 12, color: '#9ca3af', fontFamily: fonts.regular, paddingVertical: 8 },
  hintStrong: { textAlign: 'center', fontSize: 12, color: '#a855f7', fontFamily: fonts.semibold },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 12, color: '#9ca3af', fontFamily: fonts.regular },
  count: { fontSize: 12, fontFamily: fonts.bold, color: '#9333ea', backgroundColor: '#faf5ff', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  stat: { borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 8, paddingHorizontal: 10, paddingTop: 12, paddingBottom: 8, marginTop: 4 },
  statLabelWrap: { position: 'absolute', top: -8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fff', paddingHorizontal: 4 },
  statLabel: { fontSize: 9, fontFamily: fonts.bold, color: '#a21caf', textTransform: 'uppercase', letterSpacing: 0.25 },
  statValue: { fontSize: 14, fontFamily: fonts.bold, color: '#1f2937' },
  btn: { flex: 1, paddingVertical: 8, borderRadius: 12, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  clear: { backgroundColor: '#faf5ff', borderWidth: 1, borderColor: '#f3e8ff' },
  btnText: { fontSize: 12, fontFamily: fonts.bold },
});

import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Camera, Layer, Map, RasterSource, type CameraRef } from '@maplibre/maplibre-react-native';
import { BASE_STYLE, BASEMAPS } from '@/map/layers';
import { useMapState } from '@/map/MapContext';
import { fonts } from '@/lib/fonts';

/**
 * Before/after slider: above the line the map shows the basemap only, below it the DP layers.
 * The web app clips the GL canvas; natively we lay a second, basemap-only map over the top part
 * and keep its camera in step with the main map.
 */
export function CompareSlider({ top, bottom }: { top: number; bottom: number }) {
  const m = useMapState();
  const open = m.tool === 'compare';
  const { width, height } = useWindowDimensions();
  const [y, setY] = useState(height / 2);
  const cam = useRef<CameraRef>(null);
  const [initial, setInitial] = useState<{ center: [number, number]; zoom: number } | null>(null);

  useEffect(() => {
    if (!open) { m.viewSync.current = null; return; }
    setY(height / 2);
    setInitial({ center: m.getCenter(), zoom: m.getZoom() });
    m.viewSync.current = ({ center, zoom, bearing }) => cam.current?.jumpTo({ center, zoom, bearing });
    return () => { m.viewSync.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open || !initial) return null;
  const clamp = (v: number) => Math.max(top + 5, Math.min(height - bottom - 20, v));
  const b = BASEMAPS[m.basemap];

  return (
    <>
      <View pointerEvents="none" style={[s.clip, { height: y }]}>
        <View style={{ width, height }}>
          <Map style={StyleSheet.absoluteFill} mapStyle={BASE_STYLE as any} logo={false} attribution={false}
            compass={false} scaleBar={false} dragPan={false} touchZoom={false} doubleTapZoom={false}
            touchRotate={false} touchPitch={false}>
            <Camera ref={cam} initialViewState={initial} />
            <RasterSource id="cmp-base" tiles={[...b.tiles]} tileSize={256} maxzoom={b.maxzoom}>
              <Layer id="cmp-base-layer" type="raster" />
            </RasterSource>
          </Map>
        </View>
      </View>

      {/* web MobileCompareSlider: thin line with a ▲▼ handle in the middle */}
      <View pointerEvents="none" style={[s.line, { top: y - 0.75 }]} />
      <View
        style={[s.handle, { top: y - 20 }]}
        hitSlop={16}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderMove={(e) => setY(clamp(e.nativeEvent.pageY))}
      >
        <Text style={s.arrow}>▲</Text>
        <Text style={s.arrow}>▼</Text>
      </View>
      <HintBadge top={top + 24} />
    </>
  );
}

/** "↕️ Drag up/down to compare" for the first 4 seconds */
function HintBadge({ top }: { top: number }) {
  const [show, setShow] = useState(true);
  const [bob] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 4000);
    const loop = Animated.loop(Animated.timing(bob, { toValue: 1, duration: 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => { clearTimeout(t); loop.stop(); };
  }, [bob]);
  if (!show) return null;
  return (
    <View pointerEvents="none" style={[s.hintWrap, { top }]}>
      <View style={s.hint}>
        <Animated.Text style={{ fontSize: 16, transform: [{ translateY: bob.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-3, 3, -3] }) }] }}>↕️</Animated.Text>
        <Text style={s.hintText}>Drag up/down to compare</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  clip: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden', zIndex: 20 },
  line: { position: 'absolute', left: 0, right: 0, height: 1.5, backgroundColor: 'rgba(31,41,55,0.6)', zIndex: 21 },
  handle: { position: 'absolute', left: '50%', marginLeft: -12, width: 24, height: 40, alignItems: 'center', justifyContent: 'center', zIndex: 22 },
  arrow: { fontSize: 18, lineHeight: 17, color: '#1f2937' },
  hintWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 50, elevation: 12 },
  hint: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#f9a8d4',
    paddingHorizontal: 12, paddingVertical: 6, elevation: 10, shadowColor: '#ec4899', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 },
  },
  hintText: { fontSize: 11, fontFamily: fonts.bold, color: '#db2777' },
});

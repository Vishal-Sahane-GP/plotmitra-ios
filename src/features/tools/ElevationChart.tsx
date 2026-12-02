import { useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { fonts } from '@/lib/fonts';
import { shadow } from '@/components/ui';

export type ElevPoint = { distance: number; elevation: number };   // distance in metres

const fmtDist = (m: number) => (m < 1000 ? `${m.toFixed(0)} m` : `${(m / 1000).toFixed(2)} km`);

/** Area chart of an elevation profile; drag a finger across it to scrub */
// Same look as the web app's Recharts AreaChart (h-48, grid both ways, ~6 ticks per axis)
export function ElevationChart({ data, height = 192, onScrub }: {
  data: ElevPoint[]; height?: number; onScrub?: (index: number | null) => void;
}) {
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const pad = { l: 34, r: 8, t: 10, b: 22 };
  const w = Math.max(0, width - pad.l - pad.r);
  const h = height - pad.t - pad.b;

  const maxD = Math.max(1, data[data.length - 1]?.distance ?? 1);
  const elevs = data.map((d) => d.elevation);
  const yMin = Math.floor(Math.min(...elevs) / 10) * 10;
  const yMax = Math.max(yMin + 10, Math.ceil(Math.max(...elevs) / 10) * 10);
  const x = (d: number) => pad.l + (d / maxD) * w;
  const y = (e: number) => pad.t + h - ((e - yMin) / (yMax - yMin)) * h;

  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(d.distance).toFixed(1)},${y(d.elevation).toFixed(1)}`).join(' ');
  const area = data.length ? `${line} L${x(maxD)},${pad.t + h} L${x(0)},${pad.t + h} Z` : '';
  const yTicks = Array.from({ length: 6 }, (_, i) => yMin + ((yMax - yMin) * i) / 5);
  const xTicks = Array.from({ length: 6 }, (_, i) => (maxD * i) / 5);

  const scrub = (px: number) => {
    if (!data.length || w <= 0) return;
    const d = ((px - pad.l) / w) * maxD;
    let best = 0;
    data.forEach((p, i) => { if (Math.abs(p.distance - d) < Math.abs(data[best].distance - d)) best = i; });
    setActive(best);
    onScrub?.(best);
  };
  const end = () => { setActive(null); onScrub?.(null); };
  const a = active != null ? data[active] : null;

  return (
    <View
      style={{ height }}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => scrub(e.nativeEvent.locationX)}
      onResponderMove={(e) => scrub(e.nativeEvent.locationX)}
      onResponderRelease={end}
      onResponderTerminate={end}
    >
      {width > 0 && (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="elev" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0.05" stopColor="#ec4899" stopOpacity={0.6} />
              <Stop offset="0.6" stopColor="#a855f7" stopOpacity={0.2} />
              <Stop offset="1" stopColor="#a855f7" stopOpacity={0.02} />
            </LinearGradient>
          </Defs>
          {yTicks.map((t) => (
            <Line key={`y${t}`} x1={pad.l} x2={pad.l + w} y1={y(t)} y2={y(t)} stroke="rgba(0,0,0,0.08)" />
          ))}
          {xTicks.map((t, i) => (
            <Line key={`x${i}`} x1={x(t)} x2={x(t)} y1={pad.t} y2={pad.t + h} stroke="rgba(0,0,0,0.08)" />
          ))}
          {yTicks.map((t) => (
            <SvgText key={`yl${t}`} x={pad.l - 4} y={y(t) + 3} fontSize={9} fill="#6b7280" textAnchor="end">{Math.round(t)}</SvgText>
          ))}
          {xTicks.map((t, i) => (
            <SvgText key={`xl${i}`} x={x(t)} y={height - 6} fontSize={9} fill="#6b7280"
              textAnchor={i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'}>{fmtDist(t)}</SvgText>
          ))}
          <Path d={area} fill="url(#elev)" />
          <Path d={line} stroke="#ec4899" strokeWidth={2} fill="none" />
          {data.map((d, i) => <Circle key={i} cx={x(d.distance)} cy={y(d.elevation)} r={3} fill="#ec4899" />)}
          {a && (
            <>
              <Line x1={x(a.distance)} x2={x(a.distance)} y1={pad.t} y2={pad.t + h} stroke="#ec4899" strokeWidth={1} />
              <Circle cx={x(a.distance)} cy={y(a.elevation)} r={8} fill="#fbbf24" stroke="#fff" strokeWidth={2} />
            </>
          )}
        </Svg>
      )}
      {a && (
        <View pointerEvents="none" style={[s.tip, { left: Math.min(Math.max(0, x(a.distance) - 50), Math.max(0, width - 110)) }]}>
          <Text style={s.tipTop}>{fmtDist(a.distance)} distance</Text>
          <Text style={s.tipBottom}>{Math.round(a.elevation)} m elevation</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tip: { position: 'absolute', top: 0, width: 118, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 8, borderWidth: 1, borderColor: '#fbcfe8', paddingHorizontal: 12, paddingVertical: 4, ...shadow(4) },
  tipTop: { fontSize: 10, fontFamily: fonts.bold, color: '#db2777' },
  tipBottom: { fontSize: 10, color: '#374151', fontFamily: fonts.regular },
});

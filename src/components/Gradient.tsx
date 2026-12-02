import { useId } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

/**
 * Fills its parent with a diagonal gradient — the web app's `linear-gradient(135deg, from, to)`.
 * The parent needs `overflow: 'hidden'` (and its borderRadius) to clip it.
 * `horizontal` gives `linear-gradient(to right, …)`.
 */
export function Gradient({ from = '#a855f7', to = '#ec4899', horizontal }: { from?: string; to?: string; horizontal?: boolean }) {
  const id = `g${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2={horizontal ? '0' : '1'}>
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}

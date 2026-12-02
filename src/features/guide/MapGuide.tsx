import { useEffect, useState, type ComponentRef, type RefObject } from 'react';
import { Animated, AppState, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import Svg, { Path } from 'react-native-svg';
import { usePresence } from '@/components/ui';
import { Gradient } from '@/components/Gradient';
import { fonts } from '@/lib/fonts';

// plotmitrafront MapGuideTooltip.jsx: "Zoom in to explore" card with a pinch animation and a Next button

// framer-motion's 'easeInOut'
const EASE_IN_OUT = Easing.bezier(0.42, 0, 0.58, 1);

const loop = (v: Animated.Value, ms: number, delay = 0, ease = Easing.inOut(Easing.ease)) =>
  Animated.loop(Animated.sequence([Animated.delay(delay), Animated.timing(v, { toValue: 1, duration: ms, easing: ease, useNativeDriver: true })]));

/** blurTarget: ref of the BlurTargetView around the map screen (Android blurs only what is inside it) */
export function MapGuide({ visible, onClose, blurTarget }: { visible: boolean; onClose: () => void; blurTarget: RefObject<ComponentRef<typeof View> | null> }) {
  const { mounted, anim } = usePresence(visible);
  const [pinch] = useState(() => new Animated.Value(0));
  const [ring1] = useState(() => new Animated.Value(0));
  const [ring2] = useState(() => new Animated.Value(0));
  const [shine] = useState(() => new Animated.Value(0));
  const [arrow] = useState(() => new Animated.Value(0));

  // The pinch hand keeps moving until Next: Android can stop native-driven loops while the app is in
  // the background (WhatsApp, home button), so they are restarted on return and whenever one ends early.
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') setRun((n) => n + 1); });
    return () => sub.remove();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    [pinch, ring1, ring2, shine, arrow].forEach((v) => v.setValue(0));
    const all = [
      // framer keyframes [0, peak, 0] with 'easeInOut': each half eases on its own, so the fingers rest at the peak
      Animated.loop(Animated.sequence([
        Animated.timing(pinch, { toValue: 1, duration: 1000, easing: EASE_IN_OUT, useNativeDriver: true }),
        Animated.timing(pinch, { toValue: 0, duration: 1000, easing: EASE_IN_OUT, useNativeDriver: true }),
      ])),
      loop(ring1, 2000, 0, Easing.out(Easing.ease)),
      Animated.sequence([Animated.delay(1000), loop(ring2, 2000, 0, Easing.out(Easing.ease))]),
      Animated.loop(Animated.sequence([Animated.timing(shine, { toValue: 1, duration: 1800, easing: Easing.linear, useNativeDriver: true }), Animated.delay(800)])),
      loop(arrow, 900),
    ];
    // A loop only ends when stopped; if that happens while the guide is still up, start again
    all.forEach((a) => a.start(() => {
      if (alive && !retry) retry = setTimeout(() => { if (alive) setRun((n) => n + 1); }, 300);
    }));
    return () => {
      alive = false;
      if (retry) clearTimeout(retry);
      all.forEach((a) => a.stop());
    };
  }, [visible, run, pinch, ring1, ring2, shine, arrow]);

  if (!mounted) return null;
  // 0 → 1 → 0 over one cycle
  const wave = (v: Animated.Value) => v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0] });
  // Moved on a View, not on the Text: native-driven transforms on Animated.Text don't show on Android
  const finger = (dx: number, dy: number, rotate: string) => ({
    transform: [
      { translateX: pinch.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) },
      { translateY: pinch.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) },
      { rotate },
      { scale: pinch.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] }) },
    ],
  });
  const ring = (v: Animated.Value, color: string) => ({
    borderColor: color,
    opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.6] }) }],
  });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.overlay, { opacity: anim }]}>
      {/* version1 backdrop: light blur + dark dim. The dim sits on its own child: an elevated view
          with a see-through background shows its own Android shadow through it (dark side bands). */}
      <BlurView pointerEvents="none" blurTarget={blurTarget} blurMethod="dimezisBlurView" intensity={12} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.dim]} />
      <Animated.View style={[s.cardWrap, { transform: [
        { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
        { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) },
      ] }]}>
      <View style={s.card}>
        <View style={s.imageWrap}>
          <Gradient from="#fdf4ff" to="#fce7f3" />
          <Image source={require('../../../assets/images/map-guide.jpg')} style={s.image} resizeMode="cover" />
          <Animated.View style={[s.ring, ring(ring1, 'rgba(168,85,247,0.35)')]} />
          <Animated.View style={[s.ring, ring(ring2, 'rgba(236,72,153,0.3)')]} />
          {/* One hand, two fingers spreading apart (pinch-zoom) */}
          <View style={s.hand}>
            <Animated.View collapsable={false} style={[s.finger, finger(20, -20, '-15deg')]}><Text style={[s.emoji, { fontSize: 30 }]}>👆</Text></Animated.View>
            <Animated.View collapsable={false} style={[s.finger, finger(-18, 18, '150deg')]}><Text style={[s.emoji, { fontSize: 26 }]}>👆</Text></Animated.View>
          </View>
          {/* Fade into the white card */}
          <View style={s.fade}><Gradient from="rgba(255,255,255,0)" to="#ffffff" /></View>
        </View>
        <View style={s.body}>
          <View style={{ alignItems: 'center' }}>
            <Text style={s.title}>Zoom in to explore</Text>
            <Text style={s.text}>Pinch or scroll to zoom into the map</Text>
          </View>
          <Pressable onPress={onClose} style={({ pressed }) => [s.next, pressed && { transform: [{ scale: 0.97 }] }]}>
            <Gradient />
            <Animated.View pointerEvents="none" style={[s.shine, { transform: [{ translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-250, 250] }) }] }]} />
            <Text style={s.nextText}>Next</Text>
            <Animated.View style={{ transform: [{ translateX: wave(arrow).interpolate({ inputRange: [0, 1], outputRange: [0, 5] }) }] }}>
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                <Path d="M9 5l7 7-7 7" stroke="#fff" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </Animated.View>
          </Pressable>
        </View>
      </View>
      </Animated.View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  overlay: { alignItems: 'center', justifyContent: 'center', zIndex: 70, elevation: 30 },
  // version1: background rgba(0,0,0,0.55) + card boxShadow (user chose the web look, 2026-11-30)
  dim: { backgroundColor: 'rgba(0,0,0,0.55)' },
  // Shadow on this wrapper, because the card inside clips (overflow hidden)
  cardWrap: { width: 290, borderRadius: 24, backgroundColor: '#fff', boxShadow: '0px 32px 80px rgba(0,0,0,0.28), 0px 4px 20px rgba(0,0,0,0.1)' },
  card: { borderRadius: 24, overflow: 'hidden' },
  imageWrap: { height: 170, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  image: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0.6 },
  ring: { position: 'absolute', width: 90, height: 90, borderRadius: 45, borderWidth: 2 },
  hand: { width: 90, height: 90, alignItems: 'center', justifyContent: 'center' },
  finger: { position: 'absolute' },
  // web: filter drop-shadow(0 3px 6px rgba(0,0,0,0.25)); padding keeps the shadow from being clipped
  emoji: {
    lineHeight: 34, padding: 6, textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.25)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 6,
  },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 40 },
  body: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 20, alignItems: 'center', gap: 12 },
  title: { fontSize: 16, fontFamily: fonts.bold, color: '#111827' },
  text: { fontSize: 12, lineHeight: 20, color: '#9ca3af', fontFamily: fonts.regular, marginTop: 4 },
  next: {
    alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 10, borderRadius: 16, overflow: 'hidden', elevation: 8,
    shadowColor: '#a855f7', shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 6 },
  },
  shine: { position: 'absolute', top: 0, bottom: 0, width: 80, backgroundColor: 'rgba(255,255,255,0.25)' },
  nextText: { fontSize: 14, fontFamily: fonts.bold, color: '#fff' },
});

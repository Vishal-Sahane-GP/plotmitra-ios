import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Application from 'expo-application';
import { fonts } from '@/lib/fonts';

// Pin layers fill their box; without explicit size Android draws them at their pixel size
const MARK = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' } as const;

// Same splash as plotmitrafront/index.html (+ src/splash.js)
const BG = '#eef5fd';
const BLUE = '#004aad';
const RED = '#e81515';
const MUTED = '#4a6580';
const TRACK = '#d3e4f8';
const LOGO_SIZE = 148;
const LOGO_SCALE = LOGO_SIZE / 148;
// Logo + titles + typing line as one block: logo 148, gap 24, name 46 + gap 8 + tag 20, gap 24, typing 28
const BLOCK_HEIGHT = LOGO_SIZE + 24 + 74 + 24 + 28;
// The native splash centres the logo alone; once ours takes over, everything slides up by this much
// so the whole block sits in the middle of the screen
const LIFT = (BLOCK_HEIGHT - LOGO_SIZE) / 2;

const MIN_DURATION = 1900;   // intro sequence ends at 1.4s, then a 0.5s hold
const FADE = 450;
const PHRASES = ['DP Maps', 'Land Parcels', 'Satellite Imagery'];
// Typing plays all phrases once (~6.6s in all) and the splash waits for it before leaving
const TYPE_START = 1500;     // first phrase stays on screen until here
const TYPE_HOLD = 1000;      // pause on a fully typed phrase
const TYPE_LAST_HOLD = 600;  // pause on the last phrase before the splash fades
const CLOUD = 'M20 50h110a20 20 0 0 0 0-40 28 28 0 0 0-52-6 22 22 0 0 0-38 12A17 17 0 0 0 20 50z';

const loop = (v: Animated.Value, duration: number, easing = Easing.inOut(Easing.ease)) =>
  Animated.loop(Animated.timing(v, { toValue: 1, duration, easing, useNativeDriver: true }));

/** Fades in and slides up 6px, like pmFade */
function useFadeIn(delay: number, started: boolean) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!started) return;
    const a = Animated.timing(v, { toValue: 1, duration: 600, delay, easing: Easing.out(Easing.ease), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [v, delay, started]);
  return { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] };
}

/** Deletes the shown phrase and types the next one, once through all phrases; `done` after the last */
function useTyping(started: boolean) {
  const [text, setText] = useState(PHRASES[0]);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!started) return;
    const last = PHRASES.length - 1;
    let idx = 0; let len = PHRASES[0].length; let del = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const word = PHRASES[idx];
      let wait: number;
      if (!del && len < word.length) { len += 1; wait = 60 + Math.random() * 40; }
      else if (!del) {
        if (idx === last) { timer = setTimeout(() => setDone(true), TYPE_LAST_HOLD); return; }
        del = true; wait = TYPE_HOLD;
      }
      else if (len > 0) { len -= 1; wait = 35; }
      else { idx += 1; del = false; wait = 250; }
      setText(PHRASES[idx].slice(0, len));
      timer = setTimeout(tick, wait);
    };
    timer = setTimeout(tick, TYPE_START);
    return () => clearTimeout(timer);
  }, [started]);
  return { text, done };
}

function Cloud({ width, style, halfCycle }: { width: number; style: object; halfCycle?: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = loop(v, 6000, Easing.linear);
    a.start();
    return () => a.stop();
  }, [v]);
  // pmFloat: 0 → -6px → 0 over 6s; the second cloud is half a cycle ahead (animation-delay: -3s)
  const translateY = v.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: halfCycle ? [-6, -3, 0, -3, -6] : [0, -3, -6, -3, 0],
  });
  return (
    <Animated.View style={[{ position: 'absolute', width, height: width * (56 / 150), opacity: 0.9, transform: [{ translateY }] }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 150 56"><Path d={CLOUD} fill="#fff" /></Svg>
    </Animated.View>
  );
}

/**
 * Animated launch screen. The native splash shows the same logo card in the same place, so the
 * hand-over is seamless; this one stays until all typed phrases have shown (~6.6s) and the app is
 * `ready`, then fades out.
 */
export function AppSplash({ ready, onShown, onDone }: { ready: boolean; onShown: () => void; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const start = useRef(0);
  const fade = useRef(new Animated.Value(1)).current;
  const shadow = useRef(new Animated.Value(0)).current;
  const ripple = useRef(new Animated.Value(1)).current;
  const [marksLoaded, setMarksLoaded] = useState(0);
  // Like `pm-start` on the web: the sequence starts only once this splash is really on screen
  const [started, setStarted] = useState(false);
  const bar = useRef(new Animated.Value(0)).current;
  const caret = useRef(new Animated.Value(1)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const liftStyle = { transform: [{ translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -LIFT] }) }] };
  const { text: typed, done: typingDone } = useTyping(started);
  const name = useFadeIn(300, started);
  const tag = useFadeIn(550, started);
  const desc = useFadeIn(550, started);
  const type = useFadeIn(800, started);
  const version = Application.nativeApplicationVersion;

  useEffect(() => {
    if (!started) return;
    Animated.timing(shadow, { toValue: 1, duration: 600, easing: Easing.out(Easing.ease), useNativeDriver: true }).start();
    Animated.timing(lift, { toValue: 1, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const loops = [
      // pmRipple: 0.3s delay once, then 1.6s cycles back to back (ripple starts at 1 = invisible)
      Animated.sequence([
        Animated.delay(300),
        Animated.loop(Animated.sequence([
          Animated.timing(ripple, { toValue: 0, duration: 0, useNativeDriver: true }),
          Animated.timing(ripple, { toValue: 1, duration: 1600, easing: Easing.out(Easing.ease), useNativeDriver: true }),
        ])),
      ]),
      loop(bar, 1400),
      Animated.loop(Animated.sequence([
        Animated.timing(caret, { toValue: 1, duration: 0, useNativeDriver: true }),
        Animated.delay(500),
        Animated.timing(caret, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(500),
      ])),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [started, shadow, lift, ripple, bar, caret]);

  // Leave once the app is ready and the sequence (all typed phrases included) has played
  useEffect(() => {
    if (!ready || !started || !typingDone) return;
    const wait = Math.max(0, start.current + MIN_DURATION - Date.now());
    const t = setTimeout(() => {
      setLeaving(true);   // like pm-leaving: taps go through to the app while fading
      Animated.timing(fade, { toValue: 0, duration: FADE, useNativeDriver: true }).start(() => onDone());
    }, wait);
    return () => clearTimeout(t);
  }, [ready, started, typingDone, fade, onDone]);

  const onLayout = (e: LayoutChangeEvent) => {
    if (!height) setHeight(e.nativeEvent.layout.height);
  };

  // Let the native splash go only once our pin is drawn (both layers loaded, 800ms at most, as on the web),
  // otherwise an empty card flashes between the two splashes
  const shownRef = useRef(false);
  useEffect(() => {
    if (!height || shownRef.current) return;
    const show = () => {
      if (shownRef.current) return;
      shownRef.current = true;
      requestAnimationFrame(() => {
        onShown();                   // native splash goes…
        start.current = Date.now();  // …and our sequence starts (minimum duration counts from here)
        setStarted(true);
      });
    };
    if (marksLoaded >= 2) { show(); return; }
    const t = setTimeout(show, 800);
    return () => clearTimeout(t);
  }, [height, marksLoaded, onShown]);
  const markLoaded = () => setMarksLoaded((n) => n + 1);

  const cy = height / 2;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.root, { opacity: fade }]} onLayout={onLayout}
      pointerEvents={leaving ? 'none' : 'auto'}
      accessibilityRole="progressbar" accessibilityLabel="Loading PlotMitra">
      {height > 0 && (
        <>
          <Cloud width={150} style={{ top: height * 0.15, left: -30 }} />
          <Cloud width={110} halfCycle style={{ top: height * 0.25, right: -24 }} />

          {/* Logo card, starts where the native splash draws it, then lifts with the text */}
          <Animated.View style={[s.logoWrap, { top: cy - LOGO_SIZE / 2 }, liftStyle]}>
            <Animated.View style={[s.logoShadow, { opacity: shadow }]} />
            <View style={s.logo}>
              <View style={s.pin} accessibilityLabel="PlotMitra logo">
                <Animated.View style={[s.ripple, {
                  opacity: ripple.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
                  transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [0.2, 2.4] }) }],
                }]} />
                <Image source={require('../../../assets/images/sky-mark-red.png')} style={MARK} resizeMode="contain"
                  onLoadEnd={markLoaded} fadeDuration={0} />
                <Image source={require('../../../assets/images/sky-mark-blue.png')} style={MARK} resizeMode="contain"
                  onLoadEnd={markLoaded} fadeDuration={0} />
              </View>
            </View>
          </Animated.View>

          <Animated.View style={[s.center, { top: cy + LOGO_SIZE / 2 + 24 }, liftStyle]}>
            <View style={s.titles}>
              <Animated.Text style={[s.name, name]}>Plot<Text style={{ color: RED }}>Mitra</Text></Animated.Text>
              <Animated.Text style={[s.tag, tag]}>Sky is the Limit</Animated.Text>
            </View>
            <Animated.View style={[s.type, type]}>
              <Text style={s.explore}>Explore</Text>
              <Text style={s.typed}>{typed}</Text>
              <Animated.View style={[s.caret, { opacity: caret }]} />
            </Animated.View>
          </Animated.View>

          <View style={[s.bottom, { bottom: 56 + insets.bottom }]}>
            <Animated.Text style={[s.desc, desc]}>Land intelligence & geospatial mapping</Animated.Text>
            <View style={s.track}>
              <Animated.View style={[s.bar, {
                transform: [{ translateX: bar.interpolate({ inputRange: [0, 1], outputRange: [-48, 120] }) }],
              }]} />
            </View>
            <Text style={s.version}>{version ? `v${version}` : ' '}</Text>
          </View>
        </>
      )}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { backgroundColor: BG, zIndex: 1000, elevation: 1000, overflow: 'hidden' },
  logoWrap: { position: 'absolute', left: '50%', marginLeft: -LOGO_SIZE / 2, width: LOGO_SIZE, height: LOGO_SIZE },
  logoShadow: {
    position: 'absolute', top: 0, left: 0, width: LOGO_SIZE, height: LOGO_SIZE, borderRadius: 40 * LOGO_SCALE, backgroundColor: '#fff',
    shadowColor: BLUE, shadowOpacity: 0.18, shadowRadius: 20 * LOGO_SCALE,
    shadowOffset: { width: 0, height: 18 * LOGO_SCALE }, elevation: 14 * LOGO_SCALE,
  },
  logo: { width: LOGO_SIZE, height: LOGO_SIZE, borderRadius: 40 * LOGO_SCALE, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  pin: { width: 70 * LOGO_SCALE, height: 111 * LOGO_SCALE },
  ripple: {
    position: 'absolute', left: 13 * LOGO_SCALE, bottom: -7 * LOGO_SCALE, width: 44 * LOGO_SCALE,
    height: 12 * LOGO_SCALE, borderRadius: 22 * LOGO_SCALE, borderWidth: 2 * LOGO_SCALE, borderColor: BLUE,
  },
  center: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 24 },
  titles: { alignItems: 'center', gap: 8 },
  name: { fontSize: 38, lineHeight: 46, fontFamily: fonts.extrabold, letterSpacing: -0.76, color: BLUE },
  tag: { fontSize: 16, fontFamily: fonts.bold, color: BLUE },
  type: { height: 28, flexDirection: 'row', alignItems: 'center', gap: 6 },
  explore: { fontSize: 18, fontFamily: fonts.semibold, color: '#0a2540' },
  typed: { fontSize: 18, fontFamily: fonts.extrabold, color: RED },
  caret: { width: 2, height: 20, marginLeft: -4, borderRadius: 1, backgroundColor: RED },
  bottom: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 16 },
  desc: { marginBottom: 4, fontSize: 13, fontFamily: fonts.semibold, color: MUTED, textAlign: 'center' },
  track: { width: 120, height: 4, borderRadius: 4, backgroundColor: TRACK, overflow: 'hidden' },
  bar: { width: 48, height: 4, borderRadius: 4, backgroundColor: RED },
  version: { minHeight: 16, fontSize: 12, fontFamily: fonts.semibold, letterSpacing: 0.5, color: MUTED },
});

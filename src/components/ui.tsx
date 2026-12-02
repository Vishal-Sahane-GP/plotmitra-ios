import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Easing,
  Keyboard,
  LayoutAnimation,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
  type HostInstance,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BRAND_BLUE, TEXT_DARK, TEXT_MUTED } from '@/lib/config';
import { fonts } from '@/lib/fonts';

export const C = {
  blue: BRAND_BLUE,
  red: '#e3262d',
  dark: TEXT_DARK,
  muted: TEXT_MUTED,
  faint: '#6b7380',
  border: '#e6e9ee',
  line: '#eef0f3',
  chip: '#f1f3f6',
  page: '#f5f6f8',
  purple: '#a855f7',
  pink: '#ec4899',
  green: '#1f8a4c',
};

/**
 * Android `elevation` plus the matching iPhone shadow (iOS ignores elevation, so cards looked flat).
 * iOS hides the shadow of a view with overflow: 'hidden' — those get a separate shadow wrapper.
 */
export function shadow(elevation: number): ViewStyle {
  return {
    elevation,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: Math.min(8, Math.max(1, Math.round(elevation / 2))) },
    shadowOpacity: Math.min(0.24, 0.1 + elevation * 0.008),
    shadowRadius: Math.min(16, Math.max(1.5, elevation * 0.7)),
  };
}

/** Keeps children mounted while they animate out */
export function usePresence(visible: boolean, duration = 220) {
  const [mounted, setMounted] = useState(visible);
  const anim = useRef(new Animated.Value(visible ? 1 : 0)).current;
  useEffect(() => {
    if (visible) setMounted(true);
    Animated.timing(anim, {
      toValue: visible ? 1 : 0,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => { if (finished && !visible) setMounted(false); });
  }, [visible, anim, duration]);
  return { mounted, anim };
}

/** Android back button closes the top-most open layer */
export function useBackClose(active: boolean, onClose: () => void) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!active) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { ref.current(); return true; });
    return () => sub.remove();
  }, [active]);
}

type SheetProps = {
  /** Android draws higher-elevation siblings on top regardless of zIndex; set above the nav bar (18) to cover it */
  elevation?: number;
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  bottom?: number;
  maxHeight?: number | `${number}%`;
  height?: number | `${number}%`;
  backdrop?: boolean;
  dismissOnBackdrop?: boolean;
  style?: StyleProp<ViewStyle>;
  zIndex?: number;
  /** Called with the sheet's laid-out height (it changes as the content grows) */
  onHeight?: (h: number) => void;
  /** iPhone: move the sheet above the keyboard when one of its own inputs is focused */
  avoidKeyboard?: boolean;
};

/**
 * iPhone does not push the screen up for the keyboard like Android does. While a TextInput inside
 * the sheet is focused, returns the keyboard height to lift the sheet by (0 otherwise).
 */
function useKeyboardLift(enabled: boolean, sheet: RefObject<ViewInstance | null>) {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const animate = (duration: number) => {
      if (duration > 0) LayoutAnimation.configureNext({ duration, update: { type: LayoutAnimation.Types.keyboard } });
    };
    const show = Keyboard.addListener('keyboardWillShow', (e) => {
      const input = TextInput.State.currentlyFocusedInput() as HostInstance | null;
      const box = sheet.current;
      if (!input || !box) return;
      // Lift only for an input inside this sheet (not e.g. the search bar while the sheet is open)
      box.measureInWindow((sx, sy, sw, sh) => {
        input.measureInWindow((ix, iy) => {
          if (ix >= sx && ix <= sx + sw && iy >= sy && iy <= sy + sh) {
            animate(e.duration);
            setLift(e.endCoordinates.height);
          }
        });
      });
    });
    const hide = Keyboard.addListener('keyboardWillHide', (e) => {
      animate(e.duration);
      setLift(0);
    });
    // Sheet closed: start from 0 next time it opens (the keyboard may have hidden meanwhile)
    return () => { show.remove(); hide.remove(); setLift(0); };
  }, [enabled, sheet]);
  return enabled ? lift : 0;
}

/** Bottom sheet with slide-up animation and optional dimmed backdrop */
export function Sheet({ visible, onClose, children, bottom = 0, maxHeight = '82%', height, backdrop = true,
  dismissOnBackdrop = true, style, zIndex = 60, elevation, onHeight, avoidKeyboard = false }: SheetProps) {
  const { mounted, anim } = usePresence(visible);
  useBackClose(visible, onClose);
  const box = useRef<ViewInstance>(null);
  const lift = useKeyboardLift(avoidKeyboard && visible, box);
  const { height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  if (!mounted) return null;
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [60, 0] });
  // Lifted: sit on the keyboard and shrink so the top stays below the status bar
  const liftedBottom = Math.max(bottom, lift);
  const toPx = (v: number | `${number}%`) => (typeof v === 'number' ? v : (parseFloat(v) / 100) * winH);
  const fit = lift > 0 ? winH - liftedBottom - insets.top - 12 : Infinity;
  const sheetMax = lift > 0 ? Math.min(toPx(maxHeight), fit) : maxHeight;
  const sheetHeight = height && lift > 0 ? Math.min(toPx(height), fit) : height;
  const radius = StyleSheet.flatten(style) ?? {};
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex, ...(elevation ? { elevation } : {}) }]} pointerEvents="box-none">
      {backdrop && (
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)', opacity: anim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={dismissOnBackdrop ? onClose : undefined} />
        </Animated.View>
      )}
      {/* Outer view carries the iPhone shadow; the inner one clips the content to the rounded corners
          (iOS drops the shadow of a view with overflow: 'hidden') */}
      <Animated.View
        ref={box}
        onLayout={onHeight ? (e) => onHeight(e.nativeEvent.layout.height) : undefined}
        style={[styles.sheet, { bottom: liftedBottom, maxHeight: sheetMax, ...(sheetHeight ? { height: sheetHeight } : {}), opacity: anim, transform: [{ translateY }] }, style]}
      >
        <View style={[styles.sheetClip, sheetHeight ? { flex: 1 } : null, {
          borderTopLeftRadius: radius.borderTopLeftRadius ?? 22, borderTopRightRadius: radius.borderTopRightRadius ?? 22,
        }]}>
          {children}
        </View>
      </Animated.View>
    </View>
  );
}

export function Handle() {
  return <View style={styles.handleWrap}><View style={styles.handle} /></View>;
}

export function Button({ label, onPress, loading, disabled, variant = 'primary', style, icon, color }: {
  label: string; onPress?: () => void; loading?: boolean; disabled?: boolean;
  variant?: 'primary' | 'outline' | 'ghost'; style?: StyleProp<ViewStyle>; icon?: ReactNode; color?: string;
}) {
  const off = disabled || loading;
  const bg = variant === 'primary' ? (color ?? C.blue) : '#fff';
  const fg = variant === 'primary' ? '#fff' : (color ?? C.dark);
  return (
    <Pressable onPress={onPress} disabled={off}
      style={({ pressed }) => [styles.btn, { backgroundColor: bg },
        variant === 'outline' && { borderWidth: 1, borderColor: '#d9dde3' },
        variant === 'ghost' && { backgroundColor: 'transparent' },
        off && { opacity: 0.55 }, pressed && { opacity: 0.85 }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {icon}
          <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Small centered toast at the bottom */
export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const show = (m: string, ms = 2000) => {
    if (timer.current) clearTimeout(timer.current);
    setMsg(m);
    timer.current = setTimeout(() => setMsg(null), ms);
  };
  const node = msg ? (
    <View pointerEvents="none" style={styles.toastWrap}><Text style={styles.toast}>{msg}</Text></View>
  ) : null;
  return { show, node };
}

export const styles = StyleSheet.create({
  sheet: {
    position: 'absolute', left: 0, right: 0, backgroundColor: '#fff',
    borderTopLeftRadius: 22, borderTopRightRadius: 22, ...shadow(16),
    // Bottom sheet: shadow goes up, onto the map
    shadowOffset: { width: 0, height: -3 },
  },
  sheetClip: { flexShrink: 1, overflow: 'hidden', backgroundColor: '#fff' },
  handleWrap: { alignItems: 'center', paddingTop: 10, paddingBottom: 6 },
  handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: '#d5d9e0' },
  btn: { height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnText: { fontSize: 14, fontFamily: fonts.bold },
  toastWrap: { position: 'absolute', bottom: 90, left: 0, right: 0, alignItems: 'center', zIndex: 200 },
  toast: {
    backgroundColor: C.dark, color: '#fff', fontSize: 13, fontFamily: fonts.semibold,
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, overflow: 'hidden',
  },
});

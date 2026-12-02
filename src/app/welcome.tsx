import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthContext';
import { BRAND_BLUE, BRAND_RED, TEXT_DARK, TEXT_MUTED } from '@/lib/config';
import { fonts } from '@/lib/fonts';

// Pin layers fill their box; without explicit size Android draws them at their pixel size
const MARK = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' } as const;

const POINTS: [string, string][] = [
  ['DP & Regional Plan overlays on satellite', BRAND_BLUE],
  ['7/12 owner details in one tap', BRAND_BLUE],
  ['Client-ready PDF reports', BRAND_RED],
];

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { dismissWelcome } = useAuth();

  const explore = () => {
    dismissWelcome();
    router.replace('/map');
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.body}>
        <View style={styles.mark} accessibilityLabel="PlotMitra logo">
          <Image source={require('../../assets/images/sky-mark-red.png')} style={MARK} resizeMode="contain" />
          <Image source={require('../../assets/images/sky-mark-blue.png')} style={MARK} resizeMode="contain" />
        </View>

        <Text style={styles.title}>Every plot,{'\n'}decoded.</Text>
        <Text style={styles.subtitle}>
          Zoning, owners, ready reckoner rates and restrictions for any gut in Maharashtra.
        </Text>

        <View style={styles.points}>
          {POINTS.map(([text, color]) => (
            <View key={text} style={styles.point}>
              <View style={[styles.dot, { backgroundColor: color }]} />
              <Text style={styles.pointText}>{text}</Text>
            </View>
          ))}
        </View>
      </View>

      <Pressable onPress={explore} style={({ pressed }) => [styles.button, pressed && { opacity: 0.9 }]}>
        <Text style={styles.buttonText}>Explore the map</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 24 },
  body: { flex: 1, justifyContent: 'center', paddingBottom: '12%' },
  mark: { width: 40, height: 64 },
  title: { marginTop: 28, fontSize: 32, lineHeight: 37, fontFamily: fonts.extrabold, color: TEXT_DARK, maxWidth: 320 },
  subtitle: { marginTop: 12, fontSize: 16, lineHeight: 25, fontFamily: fonts.regular, color: TEXT_MUTED, maxWidth: 290 },
  points: { marginTop: 24, gap: 12, maxWidth: 320 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pointText: { fontSize: 14, fontFamily: fonts.semibold, color: TEXT_DARK },
  button: { height: 52, borderRadius: 12, backgroundColor: BRAND_BLUE, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontFamily: fonts.bold },
});

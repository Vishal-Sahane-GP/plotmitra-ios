import { useState } from 'react';
import { ActivityIndicator, Animated, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConsentBoxes, type LegalDoc } from '@/components/ConsentCheckbox';
import { useBackClose, usePresence } from '@/components/ui';
import { BRAND_BLUE } from '@/lib/config';
import { fonts } from '@/lib/fonts';

/**
 * "Welcome to PlotMitra": logo, texts, the three consent boxes and Continue.
 * Used as the last login step (after the OTP) and inside the map card below.
 * Continue works only with both required boxes ticked.
 */
export function ConsentForm({ initialMarketing, onAccept, onOpenLegal }: {
  initialMarketing: boolean;
  /** Saves the acceptance (server, or the phone when offline); resolves when the form may close */
  onAccept: (marketing: boolean) => Promise<unknown>;
  onOpenLegal?: (doc: LegalDoc) => void;
}) {
  const [terms, setTerms] = useState(false);
  const [data, setData] = useState(false);
  // null = untouched: follow the server's earlier offers choice
  const [offersPick, setOffersPick] = useState<boolean | null>(null);
  const offers = offersPick ?? initialMarketing;
  const [saving, setSaving] = useState(false);
  const ready = terms && data;

  const openLegal = onOpenLegal ?? ((doc: LegalDoc) => router.push(`/legal?doc=${doc}`));
  const accept = async () => {
    if (!ready || saving) return;
    setSaving(true);
    try { await onAccept(offers); } finally { setSaving(false); }
  };

  return (
    <View style={s.form}>
      {/* PlotMitra pin, same image as the login screen (smaller box; the image has space around the pin) */}
      <Image source={require('../../../assets/images/splash-logo.png')} style={s.logo} resizeMode="contain"
        accessibilityLabel="PlotMitra" />
      <View style={{ gap: 6 }}>
        <Text style={s.title} accessibilityRole="header">Welcome to PlotMitra</Text>
        <Text style={s.sub}>Before you continue, please review and accept the following terms.</Text>
      </View>

      <View style={{ gap: 12 }}>
        <ConsentBoxes
          terms={terms} data={data} offers={offers}
          onTerms={() => setTerms((v) => !v)} onData={() => setData((v) => !v)} onOffers={() => setOffersPick(!offers)}
          onOpenLegal={openLegal}
          disabled={saving}
        />
      </View>

      <Pressable onPress={accept} disabled={!ready || saving}
        accessibilityRole="button" accessibilityState={{ disabled: !ready || saving }}
        style={({ pressed }) => [s.button, (!ready || saving) && { opacity: 0.55 }, pressed && { transform: [{ scale: 0.98 }] }]}>
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={s.buttonText}>Continue</Text>}
      </Pressable>
    </View>
  );
}

/**
 * Map screen: the same form as a card for users who were already logged in (server says accepted: false),
 * or who closed the app on the login's Terms step.
 * Cannot be skipped: no close button, backdrop and Android back do nothing; only Continue closes it.
 * An overlay inside the map screen (not a Modal), so the Terms / Privacy screen can open on top of it.
 */
export function TermsConsentCard({ visible, initialMarketing, onAccept }: {
  visible: boolean;
  initialMarketing: boolean;
  onAccept: (marketing: boolean) => Promise<unknown>;
}) {
  const insets = useSafeAreaInsets();
  const { mounted, anim } = usePresence(visible);

  // Swallow Android back while the card is up (the Terms screen on top handles its own back)
  useBackClose(visible, () => {});

  if (!mounted) return null;
  return (
    <Animated.View style={[s.backdrop, { opacity: anim }]}>
      {/* Taps on the dark area do nothing */}
      <ScrollView
        contentContainerStyle={[s.scroll, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
        bounces={false}
      >
        <Animated.View style={[s.card, { transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}
          accessibilityViewIsModal>
          <ConsentForm initialMarketing={initialMarketing} onAccept={onAccept} />
        </Animated.View>
      </ScrollView>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  // Above every sheet / panel of the map screen (Android orders by elevation)
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,6,22,0.85)', zIndex: 200, elevation: 60 },
  scroll: { flexGrow: 1, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  card: {
    width: '100%', maxWidth: 360, backgroundColor: '#fff', borderRadius: 16, padding: 24, elevation: 12,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 16, shadowOffset: { width: 0, height: 8 },
  },
  form: { gap: 20 },
  // Same size as the login screen: a 130 box shows the pin at ~63×98; the negative margin takes back
  // the image's empty space so the card stays compact
  logo: { alignSelf: 'center', width: 130, height: 130, marginVertical: -12 },
  title: { fontSize: 20, fontFamily: fonts.semibold, color: '#111827', textAlign: 'center' },
  sub: { fontSize: 14, lineHeight: 21, fontFamily: fonts.regular, color: '#4b5563', textAlign: 'center' },
  button: { height: 48, borderRadius: 10, backgroundColor: BRAND_BLUE, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  buttonText: { color: '#fff', fontSize: 15, fontFamily: fonts.semibold },
});

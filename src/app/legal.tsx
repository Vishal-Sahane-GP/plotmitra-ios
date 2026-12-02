import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowUp, ChevronLeft } from 'lucide-react-native';
import { C, shadow, useBackClose } from '@/components/ui';
import { fonts } from '@/lib/fonts';
import { LegalDocument } from '@/features/legal/LegalDocument';
import { TERMS } from '@/features/legal/termsContent';
import { PRIVACY } from '@/features/legal/privacyContent';

/**
 * Terms & Conditions / Privacy Policy, built into the app (works offline).
 * Opened from the login checkboxes and the Account page: router.push('/legal?doc=terms' | '/legal?doc=privacy').
 */

const DOCS = {
  terms: { title: 'Terms & Conditions', data: TERMS },
  privacy: { title: 'Privacy Policy', data: PRIVACY },
};

/** "↑ Top" shows after scrolling this far */
const SHOW_TOP_AFTER = 900;

export default function Legal() {
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const page = DOCS[doc === 'privacy' ? 'privacy' : 'terms'];
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  // y of each section inside the document (the document is the scroll content, so these are scroll offsets)
  const sectionY = useRef<Record<string, number>>({});
  const [showTop, setShowTop] = useState(false);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/map'));
  // Own back handler: the Account page underneath also listens to the back button and would close itself instead
  useBackClose(true, close);

  const jump = (id: string) => {
    const y = sectionY.current[id];
    if (y != null) scroll.current?.scrollTo({ y: Math.max(0, y - 4), animated: true });
  };

  return (
    <View style={[s.screen, { paddingTop: insets.top }]}>
      <View style={s.head}>
        <Pressable onPress={close} style={s.back} hitSlop={6} accessibilityLabel="Back">
          <ChevronLeft size={16} color={C.dark} />
        </Pressable>
        <Text style={s.title} numberOfLines={1}>{page.title}</Text>
      </View>

      <ScrollView
        ref={scroll}
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
        scrollEventThrottle={100}
        onScroll={(e) => {
          const far = e.nativeEvent.contentOffset.y > SHOW_TOP_AFTER;
          if (far !== showTop) setShowTop(far);
        }}
      >
        <LegalDocument
          doc={page.data}
          onSectionLayout={(id, y) => { sectionY.current[id] = y; }}
          onContentsPress={jump}
        />
      </ScrollView>

      {showTop && (
        <Pressable onPress={() => scroll.current?.scrollTo({ y: 0, animated: true })} accessibilityLabel="Back to top"
          style={({ pressed }) => [s.top, { bottom: insets.bottom + 20 }, pressed && { opacity: 0.8 }]}>
          <ArrowUp size={15} color="#fff" strokeWidth={2.5} />
          <Text style={s.topText}>Top</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  // Same header as the Account page
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  back: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.chip, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 20, fontFamily: fonts.extrabold, color: C.dark },
  top: {
    position: 'absolute', right: 16, flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 14, height: 38, borderRadius: 19, backgroundColor: C.dark, ...shadow(6),
  },
  topText: { color: '#fff', fontSize: 13, fontFamily: fonts.bold },
});

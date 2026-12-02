import { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ChevronLeft, ChevronRight, User } from 'lucide-react-native';
import { C, usePresence, useBackClose, useToast } from '@/components/ui';
import { fonts } from '@/lib/fonts';
import { events, openFeedback } from '@/lib/events';
import { prefetchBookmarks, subscribeBookmarks } from '@/lib/bookmarks';
import { isPlanActive } from '@/lib/plans';
import { useAuth } from '@/auth/AuthContext';
import { MyPropertiesSection } from '@/features/classic/ClassicSheets';

const PLAN_DESCRIPTIONS: Record<string, string> = {
  Free: 'Map, DP overlay and plot boundaries. Upgrade for owners, history and reports.',
  Basic: 'Owners, slope tool, 10 years of imagery and reports. Pro adds restriction & NOC layers.',
  Pro: 'Everything unlocked — reports, restriction & NOC layers, priority support.',
};

export function AccountPage({ visible, onClose, onOpenSaved, savedOpen }: {
  visible: boolean; onClose: () => void; onOpenSaved: () => void; savedOpen: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const { mounted, anim } = usePresence(visible);
  useBackClose(visible && !savedOpen, onClose);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const toast = useToast();

  useEffect(() => {
    if (!visible) return;
    prefetchBookmarks().then((l) => setSavedCount(l.length));
    return subscribeBookmarks((l) => setSavedCount(l.length));
  }, [visible]);

  if (!mounted) return null;
  const planName = !isPlanActive(user) ? 'Free' : user?.plan_name === 'Pro' || user?.plan_name === 'Basic' ? user.plan_name : 'Free';
  const mobile = user?.mobile ? `+${user.mobile}` : '-';
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [28, 0] });

  return (
    <Animated.View style={[s.page, { opacity: anim, transform: [{ translateY }] }]}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }}>
        <View style={s.head}>
          <Pressable onPress={onClose} style={s.back} accessibilityLabel="Back"><ChevronLeft size={16} color={C.dark} /></Pressable>
          <Text style={s.title}>Account</Text>
        </View>

        <View style={{ gap: 12 }}>
          <View style={s.profile}>
            <View style={s.avatar}><User size={20} color="#fff" /></View>
            <Text style={s.mobile}>{mobile}</Text>
          </View>

          {user && (
            <View style={s.plan}>
              <View style={s.planTop}>
                <View style={{ flex: 1 }}>
                  <Text style={s.planKicker}>Current plan</Text>
                  <Text style={s.planName}>{planName}</Text>
                </View>
                <Pressable onPress={() => events.openPayment.emit()} style={s.upgrade}>
                  <Text style={s.upgradeText}>{planName === 'Pro' ? 'Manage' : 'Upgrade'}</Text>
                </Pressable>
              </View>
              <Text style={s.planDesc}>{PLAN_DESCRIPTIONS[planName]}</Text>
            </View>
          )}

          {/* plotmitrafront My Profile: the user's submitted properties */}
          {user && <View style={s.properties}><MyPropertiesSection visible={visible} /></View>}

          <View style={s.menu}>
            <Row label="Saved plots" value={savedCount != null ? String(savedCount) : undefined} onPress={onOpenSaved} first />
            <Row label="Downloaded reports" onPress={() => toast.show('Coming soon')} />
            <Row label="Language" value="English" onPress={() => toast.show('Coming soon')} />
            <Row label="Help & feedback" onPress={() => openFeedback({ source: 'profile' })} />
            <Row label="Terms & Conditions" onPress={() => router.push('/legal?doc=terms')} />
            <Row label="Privacy Policy" onPress={() => router.push('/legal?doc=privacy')} />
            <Row label="Log out" danger onPress={async () => { await logout(); onClose(); }} />
            <Row label="Delete account" danger onPress={() => router.push('/delete-account')} />
          </View>
        </View>
        <Text style={s.foot}>PlotMitra · Sky is the Limit</Text>
      </ScrollView>
      {toast.node}
    </Animated.View>
  );
}

function Row({ label, value, onPress, danger, first }: { label: string; value?: string; onPress: () => void; danger?: boolean; first?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[s.row, !first && s.rowSep]}>
      <Text style={[s.rowLabel, danger && { color: C.red }]}>{label}</Text>
      {value != null && <Text style={s.rowValue}>{value}</Text>}
      <ChevronRight size={16} color="#9aa1ab" />
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.page, zIndex: 56, elevation: 24 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  back: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.chip, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontFamily: fonts.extrabold, color: C.dark },
  profile: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.border, borderRadius: 16, flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.blue, alignItems: 'center', justifyContent: 'center' },
  mobile: { fontSize: 14, fontFamily: fonts.bold, color: C.dark, letterSpacing: 0.3 },
  plan: { borderRadius: 16, backgroundColor: C.dark, padding: 16 },
  planTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  planKicker: { fontSize: 10, fontFamily: fonts.bold, letterSpacing: 0.8, textTransform: 'uppercase', color: '#9aa1ab' },
  planName: { fontSize: 18, fontFamily: fonts.extrabold, color: '#fff', marginTop: 2 },
  upgrade: { height: 34, paddingHorizontal: 12, borderRadius: 10, backgroundColor: C.red, justifyContent: 'center' },
  upgradeText: { color: '#fff', fontSize: 12.5, fontFamily: fonts.bold },
  planDesc: { marginTop: 10, fontSize: 12, lineHeight: 17, color: '#cfd3da', fontFamily: fonts.regular },
  properties: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 16 },
  menu: { backgroundColor: '#fff', borderWidth: 1, borderColor: C.border, borderRadius: 16, overflow: 'hidden' },
  row: { height: 48, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowSep: { borderTopWidth: 1, borderTopColor: C.line },
  rowLabel: { flex: 1, fontSize: 13.5, fontFamily: fonts.semibold, color: C.dark },
  rowValue: { fontSize: 12.5, color: C.faint, fontFamily: fonts.regular },
  foot: { marginTop: 16, fontSize: 11, color: C.faint, textAlign: 'center', fontFamily: fonts.regular },
});

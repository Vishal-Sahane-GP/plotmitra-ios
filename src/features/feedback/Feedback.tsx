import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Animated, Dimensions, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text,
  TextInput, View, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Application from 'expo-application';
import { CheckCircle2, ChevronDown, X } from 'lucide-react-native';
import { usePresence, shadow } from '@/components/ui';
import { fonts } from '@/lib/fonts';
import { events, openFeedback } from '@/lib/events';
import { getValidAccessToken, refreshAccessToken } from '@/lib/api';
import { loadMobile } from '@/lib/storage';
import { canShowPrompt, markFeedbackSubmitted, markPromptDismissed, markPromptShown } from '@/lib/feedbackRules';
import { useAuth } from '@/auth/AuthContext';

// plotmitrafront Feedback/FeedbackModal.jsx + FeedbackPrompt.jsx

const FEEDBACK_API = 'https://plotmitra.geopulsea.com/api/api/v1/feedback';
const ACCENT = '#7c3aed';
const MAX_DETAILS = 500;
const RATINGS = [
  { value: 'excellent', label: 'Excellent', emoji: '😍' },
  { value: 'good', label: 'Good', emoji: '🙂' },
  { value: 'average', label: 'Average', emoji: '😐' },
  { value: 'poor', label: 'Poor', emoji: '😞' },
];
const FEATURES = ['Maps & layers', 'Land Insights & reports', 'Search & saved plots', 'App speed', 'Other'];

type Status = 'idle' | 'login' | 'sending' | 'success' | 'error' | 'expired';

export function FeedbackModal() {
  const { isLoggedIn } = useAuth();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState('profile');
  const [rating, setRating] = useState<string | null>(null);
  const [feature, setFeature] = useState('');
  const [pickFeature, setPickFeature] = useState(false);
  const [details, setDetails] = useState('');
  const [ratingError, setRatingError] = useState(false);
  const [status, setStatus] = useState<Status>('idle');

  useEffect(() => events.openFeedback.on((d) => {
    setSource(d.source || 'profile');
    setRating(d.rating || null);
    setFeature(''); setDetails(''); setRatingError(false); setPickFeature(false);
    setStatus(isLoggedIn ? 'idle' : 'login');
    setOpen(true);
  }), [isLoggedIn]);

  const close = () => { if (status !== 'sending') setOpen(false); };

  const submit = async () => {
    if (status === 'sending') return;
    if (!rating) { setRatingError(true); return; }
    let token = await getValidAccessToken();
    if (!token) { setStatus('login'); return; }
    setStatus('sending');
    try {
      const { width, height: h } = Dimensions.get('window');
      const body = JSON.stringify({
        rating,
        feature: feature || null,
        details: details.trim() || null,
        mobile: await loadMobile(),
        meta: {
          source,
          platform: Platform.OS,
          app_version: Application.nativeApplicationVersion,
          user_agent: `PlotMitra/${Application.nativeApplicationVersion} (${Platform.OS} ${Platform.Version})`,
          screen: `${Math.round(width)}x${Math.round(h)}`,
          language: Intl.DateTimeFormat().resolvedOptions().locale,
          submitted_at: new Date().toISOString(),
        },
      });
      const send = (t: string) => fetch(FEEDBACK_API, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body,
      });
      let res = await send(token);
      if (res.status === 401 || res.status === 403) {
        token = await refreshAccessToken();
        if (!token) { setStatus('expired'); return; }
        res = await send(token);
        if (res.status === 401 || res.status === 403) { setStatus('expired'); return; }
      }
      if (!res.ok) throw new Error(String(res.status));
      markFeedbackSubmitted();
      setStatus('success');
    } catch {
      setStatus('error');   // keep what the user typed
    }
  };

  const sending = status === 'sending';
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView behavior="padding" style={[s.backdrop, { paddingTop: insets.top + height * 0.08 }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} />
        <View style={s.card}>
          <Pressable onPress={close} disabled={sending} style={[s.close, sending && { opacity: 0.5 }]} accessibilityLabel="Close">
            <X size={20} color="#6b7280" />
          </Pressable>
          {status === 'login' ? (
            <View style={s.center}>
              <Text style={s.title}>Please log in</Text>
              <Text style={s.text}>Log in to send feedback.</Text>
              <Pressable onPress={close} style={s.closeBtn}><Text style={s.closeBtnText}>Close</Text></Pressable>
            </View>
          ) : status === 'success' ? (
            <View style={s.center}>
              <CheckCircle2 size={48} color={ACCENT} strokeWidth={1.8} />
              <Text style={s.title}>Thank you!</Text>
              <Text style={s.text}>Your feedback helps us improve PlotMitra.</Text>
              <Pressable onPress={close} style={s.closeBtn}><Text style={s.closeBtnText}>Close</Text></Pressable>
            </View>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 20 }}>
              <Text style={[s.title, { paddingRight: 32 }]}>How is PlotMitra working for you?</Text>
              <View style={{ gap: 8 }}>
                <View style={s.ratings}>
                  {RATINGS.map((r) => {
                    const on = rating === r.value;
                    return (
                      <Pressable key={r.value} onPress={() => { setRating(r.value); setRatingError(false); }}
                        style={[s.rating, on && { borderColor: ACCENT, backgroundColor: '#f5f3ff' }]}>
                        <Text style={{ fontSize: 24, transform: [{ scale: on ? 1.1 : 1 }] }}>{r.emoji}</Text>
                        <Text style={[s.ratingText, on && { color: ACCENT, fontFamily: fonts.semibold }]}>{r.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {ratingError && <Text style={s.err}>Please choose a rating.</Text>}
              </View>

              {/* web: <select> "Related to (optional)" */}
              <View>
                <Pressable onPress={() => setPickFeature(!pickFeature)} style={[s.select, pickFeature && { borderColor: ACCENT }]}>
                  <Text style={[s.selectText, !feature && { color: '#9ca3af' }]}>{feature || 'Related to (optional)'}</Text>
                  <ChevronDown size={16} color="#6b7280" />
                </Pressable>
                {pickFeature && (
                  <View style={s.options}>
                    {['', ...FEATURES].map((f) => (
                      <Pressable key={f || 'none'} onPress={() => { setFeature(f); setPickFeature(false); }}
                        style={[s.option, feature === f && { backgroundColor: '#f5f3ff' }]}>
                        <Text style={[s.optionText, !f && { color: '#9ca3af' }]}>{f || 'Related to (optional)'}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>

              <TextInput value={details} onChangeText={(t) => setDetails(t.slice(0, MAX_DETAILS))} multiline numberOfLines={4}
                placeholder="What should we add or improve? (optional)" placeholderTextColor="#9ca3af" style={s.details} />

              {(status === 'error' || status === 'expired') && (
                <Text style={s.alert}>
                  {status === 'expired' ? 'Your session has expired. Please log in again.' : "Couldn't send your feedback. Please try again."}
                </Text>
              )}

              <Pressable onPress={submit} disabled={sending} style={[s.submit, sending && { opacity: 0.7 }]}>
                {sending && <ActivityIndicator size="small" color="#fff" />}
                <Text style={s.submitText}>{sending ? 'Sending…' : 'Submit Feedback'}</Text>
              </Pressable>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Small rating card after a "good moment" (report downloaded, plot saved…), rarely */
export function FeedbackPrompt() {
  const { isLoggedIn } = useAuth();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(false);
  const { mounted, anim } = usePresence(visible);

  useEffect(() => {
    let shown = false;
    let timer: ReturnType<typeof setTimeout>;
    const off = events.success.on(() => {
      if (shown || !canShowPrompt(isLoggedIn)) return;
      shown = true;
      timer = setTimeout(() => { markPromptShown(); setVisible(true); }, 1500);
    });
    return () => { off(); clearTimeout(timer); };
  }, [isLoggedIn]);

  if (!mounted) return null;
  return (
    <View pointerEvents="box-none" style={[s.promptWrap, { bottom: insets.bottom + 76 }]}>
      <Animated.View style={[s.prompt, { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
        <View style={s.promptHead}>
          <Text style={s.promptTitle}>How is PlotMitra working for you?</Text>
          <Pressable onPress={() => { setVisible(false); markPromptDismissed(); }} style={s.promptX} accessibilityLabel="Not now">
            <X size={16} color="#6b7280" />
          </Pressable>
        </View>
        <View style={s.ratings}>
          {RATINGS.map((r) => (
            <Pressable key={r.value} onPress={() => { setVisible(false); openFeedback({ rating: r.value, source: 'prompt' }); }}
              style={({ pressed }) => [s.promptRating, pressed && { borderColor: ACCENT }]}>
              <Text style={{ fontSize: 20, lineHeight: 22 }}>{r.emoji}</Text>
              <Text style={s.promptRatingText}>{r.label}</Text>
            </Pressable>
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(10,6,22,0.6)', alignItems: 'center', paddingHorizontal: 16 },
  card: { width: '100%', maxWidth: 400, backgroundColor: '#fff', borderRadius: 16, padding: 24, maxHeight: '85%', ...shadow(20) },
  close: { position: 'absolute', right: 12, top: 12, zIndex: 2, width: 36, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  title: { fontSize: 18, fontFamily: fonts.semibold, color: '#111827' },
  text: { fontSize: 14, color: '#6b7280', fontFamily: fonts.regular, textAlign: 'center' },
  closeBtn: { marginTop: 8, height: 44, paddingHorizontal: 24, borderRadius: 10, backgroundColor: ACCENT, justifyContent: 'center' },
  closeBtnText: { color: '#fff', fontSize: 14, fontFamily: fonts.semibold },
  ratings: { flexDirection: 'row', gap: 8 },
  rating: { flex: 1, height: 68, paddingHorizontal: 4, borderRadius: 10, borderWidth: 1, borderColor: '#d1d5db', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 4 },
  ratingText: { fontSize: 12, fontFamily: fonts.regular, color: '#374151' },
  err: { fontSize: 12, color: '#dc2626', fontFamily: fonts.regular },
  select: { height: 44, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: '#d1d5db', backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectText: { fontSize: 14, color: '#111827', fontFamily: fonts.regular },
  options: { marginTop: 4, borderRadius: 10, borderWidth: 1, borderColor: '#e5e7eb', backgroundColor: '#fff', overflow: 'hidden' },
  option: { paddingHorizontal: 12, paddingVertical: 10 },
  optionText: { fontSize: 14, color: '#111827', fontFamily: fonts.regular },
  details: { minHeight: 96, borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#111827', textAlignVertical: 'top', fontFamily: fonts.regular },
  alert: { fontSize: 14, color: '#b91c1c', backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fee2e2', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, overflow: 'hidden', fontFamily: fonts.regular },
  submit: { height: 48, borderRadius: 10, backgroundColor: ACCENT, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  submitText: { color: '#fff', fontSize: 15, fontFamily: fonts.semibold },
  promptWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 80, elevation: 30 },
  prompt: {
    width: '94%', maxWidth: 420, backgroundColor: '#fff', borderRadius: 16, padding: 14, gap: 12,
    borderWidth: 1, borderColor: '#e5e7eb', elevation: 12,
    shadowColor: '#141828', shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 8 },
  },
  promptHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  promptTitle: { flex: 1, fontSize: 14, fontFamily: fonts.semibold, color: '#111827' },
  promptX: { width: 32, height: 32, marginRight: -4, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  promptRating: { flex: 1, height: 56, borderRadius: 10, borderWidth: 1, borderColor: '#d1d5db', alignItems: 'center', justifyContent: 'center', gap: 2 },
  promptRatingText: { fontSize: 11, fontFamily: fonts.regular, color: '#374151' },
});

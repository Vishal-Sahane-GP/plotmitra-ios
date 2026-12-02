import { useEffect, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { X } from 'lucide-react-native';
import { Sheet } from '@/components/ui';
import { Gradient } from '@/components/Gradient';
import { fonts } from '@/lib/fonts';
import { events } from '@/lib/events';
import { getValidAccessToken } from '@/lib/api';
import { isPro } from '@/lib/plans';
import type { Parcel } from '@/lib/types';
import { useAuth } from '@/auth/AuthContext';
import { gatherParcelContext } from './chatContext';

// plotmitrafront Chat/ChatPanel.jsx inside the mobile "Land Assistant" bottom sheet (MobileInterface.jsx)

const CHAT_URL = 'https://plotmitra.geopulsea.com/api/api/chat';
const SUGGESTIONS = ['Ready Reckoner Rate', 'Affected layers', 'Owner info', 'Area'];
type Msg = { from: 'user' | 'bot'; text: string };

export function ChatSheet({ visible, onClose, parcel }: { visible: boolean; onClose: () => void; parcel: Parcel | null }) {
  const insets = useSafeAreaInsets();
  return (
    <Sheet visible={visible} onClose={onClose} bottom={0} height="55%" zIndex={60} elevation={20} backdrop={false}
      style={{ borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, paddingBottom: insets.bottom }}>
        <View style={s.handleWrap}><View style={s.handle} /></View>
        <View style={s.header}>
          <Text style={s.title}>Land Assistant</Text>
          <Pressable onPress={onClose} hitSlop={8} style={{ padding: 8 }} accessibilityLabel="Close"><X size={20} color="#4b5563" /></Pressable>
        </View>
        <Chat parcel={parcel} onClose={onClose} />
      </KeyboardAvoidingView>
    </Sheet>
  );
}

function Chat({ parcel, onClose }: { parcel: Parcel | null; onClose: () => void }) {
  const { isLoggedIn, user } = useAuth();
  const pro = isPro(user);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const ctxPromise = useRef<Promise<unknown> | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const place = parcel ? `${parcel.gut ? `Gut ${parcel.gut} · ` : ''}${parcel.villageEn || parcel.village || 'Selected parcel'}` : null;

  useEffect(() => {
    if (isLoggedIn && pro && messages.length === 0) {
      setMessages([{ from: 'bot', text: parcel
        ? `Hi! I can see you've selected ${place}. Ask me about its rate, owner, affected zones, or area.`
        : "Hi! Tap any parcel on the map and I'll tell you its rate, owner, affected zones, and area." }]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, pro]);

  useEffect(() => {
    ctxPromise.current = parcel && pro ? gatherParcelContext(parcel).catch(() => null) : null;
  }, [parcel?.gut, parcel?.village, parcel?.coordinates?.lat, parcel?.coordinates?.lng, pro]);

  const send = async (text?: string) => {
    const q = (text ?? input).trim();
    if (!q || typing) return;
    const history = messages.map((m) => ({ role: m.from === 'user' ? 'user' : 'bot', text: m.text }));
    setMessages((p) => [...p, { from: 'user', text: q }]);
    setInput(''); setTyping(true);
    const context = ctxPromise.current ? await ctxPromise.current : null;
    let reply: string;
    try {
      const token = await getValidAccessToken();
      const res = await fetch(CHAT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ question: q, context, history }),
      });
      if (!res.ok) {
        reply = res.status === 403 ? 'The Land Assistant is available on the Pro plan.'
          : res.status === 401 ? 'Please log in again to continue.'
            : res.status === 502 ? 'The assistant is busy right now. Please try again in a moment.'
              : 'Sorry, something went wrong. Please try again.';
      } else {
        reply = (await res.json()).reply || 'No response.';
      }
    } catch {
      reply = 'Network error. Please check your connection and try again.';
    }
    setMessages((p) => [...p, { from: 'bot', text: reply }]);
    setTyping(false);
  };

  if (!isLoggedIn || !pro) {
    return (
      <ScrollView contentContainerStyle={s.gate}>
        <View style={s.crown}><Text style={{ fontSize: 30 }}>👑</Text></View>
        <View style={{ alignItems: 'center' }}>
          <Text style={s.gateTitle}>Unlock the Land Assistant</Text>
          <Text style={s.gateText}>
            {isLoggedIn ? 'Upgrade to Pro to chat about any parcel’s data.' : 'Login and upgrade to Pro to chat about any parcel’s data.'}
          </Text>
        </View>
        <View style={{ gap: 6 }}>
          {['Ask about ready reckoner rates', 'Check affected zones instantly', 'Get owner & area answers'].map((t) => (
            <View key={t} style={s.tickRow}><Text style={s.tickMark}>✓</Text><Text style={s.tick}>{t}</Text></View>
          ))}
        </View>
        <Pressable style={s.gateBtn} onPress={() => { onClose(); (isLoggedIn ? events.openPayment : events.openLogin).emit(); }}>
          <Gradient />
          <Text style={s.gateBtnText}>{isLoggedIn ? 'Upgrade to Pro 👑' : 'Login to Continue'}</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4 }}>
        <View style={[s.chip, parcel ? s.chipOn : s.chipOff]}>
          <View style={[s.chipDot, { backgroundColor: parcel ? '#a855f7' : '#fb923c' }]} />
          <Text style={[s.chipText, { color: parcel ? '#7e22ce' : '#c2410c' }]} numberOfLines={1}>
            {place ?? 'No parcel selected — tap one on the map'}
          </Text>
        </View>
      </View>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 10 }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        {messages.map((m, i) => (
          <View key={i} style={[s.bubble, m.from === 'user' ? s.user : s.bot]}>
            {m.from === 'user' && <Gradient />}
            <Text style={[s.msg, m.from === 'user' && { color: '#fff' }]}>{m.text}</Text>
          </View>
        ))}
        {typing && <TypingDots />}
      </ScrollView>
      <View style={s.suggest}>
        {SUGGESTIONS.map((t) => (
          <Pressable key={t} onPress={() => send(t)} disabled={typing}
            style={({ pressed }) => [s.sugg, typing && { opacity: 0.5 }, pressed && { borderColor: '#d8b4fe', backgroundColor: '#faf5ff' }]}>
            <Text style={s.suggText}>{t}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.inputRow}>
        <TextInput value={input} onChangeText={setInput} onSubmitEditing={() => send()} returnKeyType="send"
          placeholder={parcel ? 'Ask about this parcel…' : 'Ask me anything…'} placeholderTextColor="#9ca3af" style={s.input} />
        <Pressable onPress={() => send()} disabled={typing || !input.trim()}
          style={[s.send, (typing || !input.trim()) && { opacity: 0.5 }]} accessibilityLabel="Send">
          <Gradient />
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
            <Path d="M5 12h14M13 6l6 6-6 6" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </Pressable>
      </View>
    </View>
  );
}

/** Three grey dots fading in turn */
function TypingDots() {
  const [dots] = useState(() => [0, 1, 2].map(() => new Animated.Value(0)));
  useEffect(() => {
    const loops = dots.map((v, i) => Animated.loop(Animated.sequence([
      Animated.delay(i * 200),
      Animated.timing(v, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 500, useNativeDriver: true }),
      Animated.delay((2 - i) * 200),
    ])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [dots]);
  return (
    <View style={[s.bubble, s.bot, { flexDirection: 'row', gap: 4, paddingVertical: 10 }]}>
      {dots.map((v, i) => (
        <Animated.View key={i} style={[s.typingDot, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }]} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  handleWrap: { alignItems: 'center', paddingTop: 12, paddingBottom: 4 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#d1d5db' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 8,
    backgroundColor: '#faf5ff', borderBottomWidth: 1, borderBottomColor: '#111827',
  },
  title: { fontSize: 18, fontFamily: fonts.bold, color: '#111827' },
  gate: { alignItems: 'center', gap: 16, paddingVertical: 32, paddingHorizontal: 20 },
  crown: { width: 64, height: 64, borderRadius: 16, backgroundColor: '#fefce8', alignItems: 'center', justifyContent: 'center' },
  gateTitle: { fontSize: 14, fontFamily: fonts.semibold, color: '#334155' },
  gateText: { fontSize: 12, color: '#94a3b8', textAlign: 'center', fontFamily: fonts.regular, marginTop: 4 },
  tickRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  tickMark: { fontSize: 12, color: '#22c55e', fontFamily: fonts.regular },
  tick: { fontSize: 12, color: '#4b5563', fontFamily: fonts.regular },
  gateBtn: { overflow: 'hidden', borderRadius: 12, paddingHorizontal: 24, paddingVertical: 10, marginTop: 4, elevation: 6 },
  gateBtnText: { fontSize: 14, fontFamily: fonts.bold, color: '#fff' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
  chipOn: { backgroundColor: '#faf5ff', borderColor: '#f3e8ff' },
  chipOff: { backgroundColor: '#fff7ed', borderColor: '#ffedd5' },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { flex: 1, fontSize: 12, fontFamily: fonts.semibold },
  bubble: { maxWidth: '85%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, overflow: 'hidden' },
  user: { alignSelf: 'flex-end', borderBottomRightRadius: 6 },
  bot: { alignSelf: 'flex-start', backgroundColor: '#f3f4f6', borderBottomLeftRadius: 6 },
  msg: { fontSize: 13, lineHeight: 17, color: '#1f2937', fontFamily: fonts.regular },
  typingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#9ca3af' },
  suggest: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 12, paddingBottom: 8 },
  sugg: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: '#e5e7eb', backgroundColor: '#fff' },
  suggText: { fontSize: 11.5, color: '#4b5563', fontFamily: fonts.regular },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  input: { flex: 1, height: 38, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: '#e5e7eb', backgroundColor: '#fff', fontSize: 14, color: '#111827', fontFamily: fonts.regular, paddingVertical: 0 },
  send: { width: 36, height: 36, borderRadius: 18, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});

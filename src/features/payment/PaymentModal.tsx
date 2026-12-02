import { useEffect, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Gradient } from '@/components/Gradient';
import { fonts } from '@/lib/fonts';
import { api, ApiError } from '@/lib/api';
import { loadMobile } from '@/lib/storage';
import { isPlanActive, PLANS, type Plan } from '@/lib/plans';
import { useAuth } from '@/auth/AuthContext';
import { RazorpayCheckout, type RazorpayOptions } from './RazorpayCheckout';
import { shadow } from '@/components/ui';

// plotmitrafront PaymentModal.jsx + ProPlanCard.jsx

type Order = { key_id: string; amount: number; currency: string; order_id: string };

export function PaymentModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { user, refreshUser } = useAuth();
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('yearly');
  // Pro is listed first and picked by default (monthly and yearly); the user can still pick another
  const proOf = (c: 'monthly' | 'yearly') => PLANS[c].find((p) => p.isPro) ?? null;
  const [selected, setSelected] = useState<Plan | null>(() => proOf('yearly'));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [checkout, setCheckout] = useState<RazorpayOptions | null>(null);
  const active = isPlanActive(user);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (visible) { setSelected(proOf(cycle)); setError(null); setSuccess(false); setLoading(false); } }, [visible]);

  const plans = [...PLANS[cycle].filter((p) => p.isPro), ...PLANS[cycle].filter((p) => !p.isPro)].map((p) =>
    p.name === 'Free' || (user?.plan_name === 'Basic' && p.name === 'Basic') ? { ...p, disabled: true } : p);

  const pay = async () => {
    const plan = selected;
    if (!plan || plan.disabled) return;
    setLoading(true); setError(null);
    try {
      const order = await api<Order>('/payments/create-order', {
        body: { plan_id: plan.plan_id, purpose: plan.purpose, remark: plan.remark },
      });
      setCheckout({
        key: order.key_id,
        amount: order.amount * 100,
        currency: order.currency,
        order_id: order.order_id,
        name: 'PlotMitra',
        description: `${plan.name} Plan`,
        theme: { color: plan.color },
        prefill: { contact: (await loadMobile()) || '' },
      });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Order creation failed');
      setLoading(false);
    }
  };

  const onResult: Parameters<typeof RazorpayCheckout>[0]['onResult'] = async (r) => {
    setCheckout(null);
    if (!r.ok) {
      setLoading(false);
      if (!r.cancelled) setError(r.error || 'Payment failed. Please try again.');
      return;
    }
    try {
      await api('/payments/verify-payment', { body: r.data });
      setSuccess(true);
      refreshUser();
    } catch {
      setError('Payment verification failed. Contact support.');
    } finally {
      setLoading(false);
    }
  };

  const close = () => { if (!loading || success) onClose(); };
  const showActive = (active && user?.plan_name === 'Pro') || success;
  const activeFeatures = PLANS.monthly.find((p) => p.name === (user?.plan_name === 'Basic' ? 'Basic' : 'Pro'))?.features ?? [];

  return (
    <>
      <Modal visible={visible && !checkout} transparent animationType="fade" onRequestClose={close}>
        <View style={s.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} />
          {/* iPhone: shadow on this wrapper — the inner view clips its corners, which hides its own shadow */}
          <View style={s.cardShadow}>
          <View style={s.card}>
            {/* Header */}
            <View style={s.header}>
              <Gradient />
              <SwingingCrown />
              <Text style={s.title}>{active ? 'Your Plan' : 'Choose Your Plan'}</Text>
              <Text style={s.sub}>{active ? 'Your subscription is active' : 'Unlock the full power of PlotMitra'}</Text>
            </View>

            {showActive && user ? (
              <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }}>
                <View style={s.activeBox}>
                  <Text style={{ fontSize: 24, marginBottom: 4 }}>{user.plan_name === 'Basic' ? '⚡' : '👑'}</Text>
                  <Text style={s.activeName}>{user.plan_name} Plan</Text>
                  {!!user.expires_at && (
                    <Text style={s.activeUntil}>
                      Active until {new Date(user.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                    </Text>
                  )}
                  <View style={s.activeBadge}><View style={s.activeDot} /><Text style={s.activeBadgeText}>Active</Text></View>
                </View>
                <View style={{ gap: 8 }}>
                  {activeFeatures.map((f) => (
                    <View key={f} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={s.featTick}>✓</Text><Text style={s.feat}>{f}</Text>
                    </View>
                  ))}
                </View>
                <Pressable onPress={onClose} style={s.bigBtn}>
                  <Gradient />
                  <Text style={s.bigBtnText}>Continue Using PlotMitra</Text>
                </Pressable>
              </ScrollView>
            ) : (
              <>
                <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 16, gap: 12 }}>
                  <View style={s.cycle}>
                    {(['monthly', 'yearly'] as const).map((c) => (
                      <Pressable key={c} onPress={() => { setCycle(c); setSelected(proOf(c)); }} style={[s.cycleBtn, cycle === c && s.cycleOn]}>
                        <Text style={[s.cycleText, cycle === c && { color: '#111827' }]}>{c === 'monthly' ? 'Monthly' : 'Yearly'}</Text>
                      </Pressable>
                    ))}
                  </View>
                  {plans.map((p) => <PlanCard key={p.id} plan={p} selected={selected?.id === p.id} yearly={cycle === 'yearly'} onSelect={setSelected} />)}
                </ScrollView>

                {!!error && <Text style={s.error}>{error}</Text>}
                {success && <Text style={s.success}>🎉 Payment successful! Welcome to {selected?.name}!</Text>}

                <View style={{ paddingHorizontal: 16, paddingBottom: 20 }}>
                  {selected && !selected.disabled && !success && (
                    <Pressable onPress={pay} disabled={loading} style={({ pressed }) => [s.payBtn, loading && { opacity: 0.6 }, pressed && { transform: [{ scale: 0.97 }] }]}>
                      <Gradient from={selected.gradient?.[0]} to={selected.gradient?.[1]} />
                      <Text style={s.payText}>{loading ? 'Processing...' : `Pay ${selected.priceLabel} · ${selected.name} Plan`}</Text>
                    </Pressable>
                  )}
                  <Pressable onPress={close} style={{ paddingVertical: 8 }}>
                    <Text style={s.later}>{success ? 'Close' : 'Maybe later'}</Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
          </View>
        </View>
      </Modal>
      <RazorpayCheckout options={checkout} onResult={onResult} />
    </>
  );
}

/** Plan row (web: plan card / ProPlanCard) */
function PlanCard({ plan, selected, yearly, onSelect }: { plan: Plan; selected: boolean; yearly: boolean; onSelect: (p: Plan) => void }) {
  return (
    <Pressable onPress={() => !plan.disabled && onSelect(plan)}
      style={({ pressed }) => [s.plan, {
        borderColor: selected ? plan.color : '#e5e7eb',
        backgroundColor: selected ? plan.bgColor : '#fafafa',
        opacity: plan.disabled ? 0.6 : 1,
      }, pressed && !plan.disabled && { transform: [{ scale: 0.98 }] }]}>
      {plan.isPro && <Text style={s.proBadge}>PRO</Text>}
      {plan.recommended && (
        <View style={s.reco}>
          <Gradient from={plan.gradient?.[0]} to={plan.gradient?.[1]} />
          <Text style={s.recoText}>⭐ RECOMMENDED</Text>
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={[s.radio, { borderColor: selected ? plan.color : '#d1d5db', backgroundColor: selected ? plan.color : '#fff' }]}>
            {selected && <View style={s.radioDot} />}
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 16 }}>{plan.emoji}</Text>
              <Text style={s.planName}>{plan.name}</Text>
              {plan.disabled && <Text style={s.current}>CURRENT</Text>}
            </View>
            <Text style={s.featLine}>{plan.features.join(' · ')}</Text>
          </View>
        </View>
        <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
          <Text style={[s.price, { color: plan.disabled ? '#9ca3af' : plan.color }]}>
            {plan.priceLabel}{!!plan.priceLabel1 && <Text style={s.priceNote}>{plan.priceLabel1}</Text>}
          </Text>
          <Text style={s.period}>/{plan.period}</Text>
          {yearly && <Text style={s.off}>17% OFF</Text>}
        </View>
      </View>
    </Pressable>
  );
}

/** 👑 rocking 0 → -10° → 10° → 0 every 2s */
function SwingingCrown() {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 2000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <Animated.Text style={{ fontSize: 36, transform: [{ rotate: v.interpolate({ inputRange: [0, 0.33, 0.66, 1], outputRange: ['0deg', '-10deg', '10deg', '0deg'] }) }] }}>
      👑
    </Animated.Text>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 16 },
  cardShadow: { backgroundColor: '#fff', borderRadius: 24, maxHeight: '90%', ...shadow(20) },
  card: { flexShrink: 1, backgroundColor: '#fff', borderRadius: 24, overflow: 'hidden' },
  header: { alignItems: 'center', paddingHorizontal: 24, paddingTop: 16, paddingBottom: 16, overflow: 'hidden' },
  title: { fontSize: 20, fontFamily: fonts.bold, color: '#fff', marginTop: 8 },
  sub: { fontSize: 12, color: '#f3e8ff', fontFamily: fonts.regular, marginTop: 4 },
  activeBox: { borderRadius: 16, padding: 16, alignItems: 'center', backgroundColor: 'rgba(168,85,247,0.08)', borderWidth: 1, borderColor: 'rgba(168,85,247,0.2)' },
  activeName: { fontSize: 18, fontFamily: fonts.bold, color: '#1f2937' },
  activeUntil: { fontSize: 12, color: '#9ca3af', marginTop: 4, fontFamily: fonts.regular },
  activeBadge: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#f0fdf4', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  activeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#22c55e' },
  activeBadgeText: { fontSize: 12, fontFamily: fonts.bold, color: '#16a34a' },
  featTick: { fontSize: 12, fontFamily: fonts.bold, color: '#22c55e' },
  feat: { fontSize: 12, color: '#4b5563', fontFamily: fonts.regular },
  bigBtn: { overflow: 'hidden', borderRadius: 16, paddingVertical: 12, alignItems: 'center' },
  bigBtnText: { fontSize: 14, fontFamily: fonts.bold, color: '#fff' },
  cycle: { flexDirection: 'row', backgroundColor: '#f3f4f6', borderRadius: 16, padding: 4, marginBottom: 4 },
  cycleBtn: { flex: 1, paddingVertical: 8, borderRadius: 12, alignItems: 'center' },
  cycleOn: { backgroundColor: '#fff', elevation: 2, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  cycleText: { fontSize: 14, fontFamily: fonts.semibold, color: '#6b7280' },
  plan: { borderWidth: 2, borderRadius: 16, padding: 16 },
  proBadge: { position: 'absolute', top: 8, right: 8, fontSize: 9, fontFamily: fonts.bold, color: '#ea580c', backgroundColor: '#fff7ed', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  reco: { position: 'absolute', top: -10, left: 16, borderRadius: 999, overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 2, zIndex: 2 },
  recoText: { fontSize: 10, fontFamily: fonts.bold, color: '#fff' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' },
  planName: { fontSize: 14, fontFamily: fonts.bold, color: '#1f2937' },
  current: { fontSize: 9, fontFamily: fonts.bold, color: '#6b7280', backgroundColor: '#f3f4f6', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  featLine: { fontSize: 10, color: '#6b7280', lineHeight: 15, marginTop: 4, fontFamily: fonts.regular },
  price: { fontSize: 18, fontFamily: fonts.bold },
  priceNote: { fontSize: 8, color: '#1f2937', fontFamily: fonts.regular },
  period: { fontSize: 10, color: '#9ca3af', fontFamily: fonts.regular },
  off: { marginTop: 4, fontSize: 9, fontFamily: fonts.bold, color: '#16a34a', backgroundColor: '#f0fdf4', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  error: { marginHorizontal: 16, marginBottom: 12, backgroundColor: '#fef2f2', color: '#dc2626', fontSize: 12, padding: 12, borderRadius: 12, overflow: 'hidden', textAlign: 'center', fontFamily: fonts.regular },
  success: { marginHorizontal: 16, marginBottom: 12, backgroundColor: '#f0fdf4', color: '#16a34a', fontSize: 14, padding: 12, borderRadius: 12, overflow: 'hidden', textAlign: 'center', fontFamily: fonts.semibold },
  payBtn: { overflow: 'hidden', borderRadius: 16, paddingVertical: 16, alignItems: 'center', marginBottom: 8, elevation: 6 },
  payText: { fontSize: 16, fontFamily: fonts.bold, color: '#fff' },
  later: { fontSize: 14, color: '#9ca3af', textAlign: 'center', fontFamily: fonts.regular },
});

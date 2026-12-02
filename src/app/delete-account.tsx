import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckCircle2, Trash2 } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import { OtpInput, type OtpInputHandle } from '@/components/OtpInput';
import { shadow, useBackClose } from '@/components/ui';
import { ApiError, authApi } from '@/lib/api';
import { OTP_LENGTH, OTP_RESEND_SECONDS } from '@/lib/config';
import { fonts } from '@/lib/fonts';
import { clearConsentPending } from '@/lib/consentApi';
import { isPlanActive } from '@/lib/plans';
import { clearAuth } from '@/lib/storage';

/**
 * Delete account (Account page → "Delete account"). Same see-through card as the login screen.
 * warn → OTP sent to the user's own number (same send-otp as login) → DELETE /auth/account { otp } → done.
 */

const RED = '#dc2626';
const FAILED = "Couldn't delete your account. Please try again.";

/** Server's own message for network problems and 4xx (e.g. wrong OTP); our text for 404 / 5xx */
const msg = (e: unknown, fallback: string) =>
  e instanceof ApiError && e.status < 500 && e.status !== 404 ? e.message : fallback;

export default function DeleteAccount() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { user, logout } = useAuth();

  const [step, setStep] = useState<'warn' | 'otp' | 'done'>('warn');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [timer, setTimer] = useState(0);
  const otpRef = useRef<OtpInputHandle>(null);

  // The backend stores "91XXXXXXXXXX"; send-otp takes the 10-digit number, as on the login screen
  const mobile10 = (user?.mobile ?? '').replace(/\D/g, '').slice(-10);
  const shown = mobile10 ? `+91 ${mobile10.slice(0, 5)} ${mobile10.slice(5)}` : 'your mobile number';
  const paidPlan = isPlanActive(user) && user?.expires_at
    ? `${user.plan_name} plan (active until ${new Date(user.expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })})`
    : null;

  useEffect(() => {
    if (timer <= 0) return;
    const t = setTimeout(() => setTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [timer]);

  useEffect(() => {
    if (step !== 'otp') return;
    const t = setTimeout(() => otpRef.current?.focus(), 350);
    return () => clearTimeout(t);
  }, [step]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/map'));

  /** Account is gone: close this screen, then log out (which returns to the Welcome screen) */
  const finish = () => {
    close();
    logout();
  };

  const goBackToWarn = () => { setStep('warn'); setOtp(''); setError(''); setTimer(0); };

  // Android back: never while deleting; OTP step goes back to the warning; done = OK
  useBackClose(true, () => {
    if (loading) return;
    if (step === 'done') finish();
    else if (step === 'otp') goBackToWarn();
    else close();
  });

  const sendOtp = async () => {
    if (!mobile10) { setError(FAILED); return; }
    setError(''); setLoading(true);
    try {
      await authApi.sendOtp(mobile10);
      setOtp('');
      setStep('otp');
      setTimer(OTP_RESEND_SECONDS);
    } catch (e) {
      setError(msg(e, 'Could not send OTP. Try again.'));
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    if (timer > 0 || loading) return;
    setError(''); setOtp(''); setLoading(true);
    try {
      await authApi.sendOtp(mobile10);
      setTimer(OTP_RESEND_SECONDS);
      otpRef.current?.focus();
    } catch (e) {
      setError(msg(e, 'Could not resend OTP. Try again.'));
    } finally {
      setLoading(false);
    }
  };

  // Deletes only on the button tap (not automatically on the 4th digit): it cannot be undone
  const confirmDelete = async () => {
    if (otp.length !== OTP_LENGTH || loading) return;
    setError(''); setLoading(true);
    try {
      await authApi.deleteAccount(otp);
      // The tokens are dead now: drop them at once (even if the app is closed before "OK"),
      // plus any Terms acceptance still waiting to be sent for this account
      await clearAuth();
      clearConsentPending();
      setStep('done');
    } catch (e) {
      setError(msg(e, FAILED));
      setOtp('');
      otpRef.current?.focus();
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.overlay}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + height * 0.1, paddingBottom: insets.bottom + 20 }]}
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        {/* iPhone: shadow on this wrapper — the inner view clips its corners, which hides its own shadow */}
        <View style={styles.cardShadow}>
        <View style={styles.card}>
          {step === 'warn' && (
            <View style={styles.section}>
              <View style={styles.header}>
                <BackButton onPress={close} label="Cancel" disabled={loading} />
              </View>
              <View style={styles.iconWrap}><Trash2 size={26} color={RED} strokeWidth={2} /></View>
              <Text style={[styles.title, { textAlign: 'center' }]}>Delete your account?</Text>

              <View style={{ gap: 8 }}>
                <Text style={styles.body}>This permanently deletes your PlotMitra account and the data linked to it, such as your saved plots.</Text>
                {paidPlan && <Text style={styles.body}>Your <Text style={styles.strong}>{paidPlan}</Text> will end.</Text>}
                <Text style={[styles.body, styles.strong]}>This cannot be undone.</Text>
                <Text style={styles.body}>We&apos;ll send an OTP to <Text style={styles.strong}>{shown}</Text> to confirm.</Text>
              </View>

              {!!error && <ErrorLine error={error} />}
              <RedButton label="Send OTP" loading={loading} onPress={sendOtp} />
              <Pressable onPress={close} disabled={loading} hitSlop={8} style={{ alignSelf: 'center' }}>
                <Text style={styles.cancel}>Cancel</Text>
              </Pressable>
            </View>
          )}

          {step === 'otp' && (
            <View style={styles.section}>
              <View style={styles.header}>
                <BackButton onPress={goBackToWarn} label="Back" disabled={loading} />
                <View style={{ gap: 4, flex: 1 }}>
                  <Text style={styles.title}>Confirm deletion</Text>
                  <Text style={styles.sub}>Code sent to {shown}</Text>
                </View>
              </View>

              <OtpInput ref={otpRef} value={otp} onChange={(v) => { setOtp(v); setError(''); }} error={!!error} />
              {!!error && <ErrorLine error={error} center />}

              <RedButton label="Delete my account" loading={loading} disabled={otp.length !== OTP_LENGTH} onPress={confirmDelete} />

              {timer > 0 ? (
                <Text style={styles.muted}>Resend OTP in 0:{String(timer).padStart(2, '0')}</Text>
              ) : (
                <Pressable onPress={resend} disabled={loading} hitSlop={8} style={{ alignSelf: 'center' }}>
                  <Text style={styles.link}>Resend OTP</Text>
                </Pressable>
              )}
            </View>
          )}

          {step === 'done' && (
            <View style={styles.section}>
              <View style={[styles.iconWrap, { backgroundColor: '#dcfce7' }]}><CheckCircle2 size={28} color="#16a34a" strokeWidth={2} /></View>
              <View style={{ gap: 8 }}>
                <Text style={[styles.title, { textAlign: 'center' }]}>Account deleted</Text>
                <Text style={[styles.body, { textAlign: 'center' }]}>
                  Your PlotMitra account has been deleted. You can sign up again anytime with your mobile number.
                </Text>
              </View>
              <Pressable onPress={finish} style={({ pressed }) => [styles.button, { backgroundColor: '#111827' }, pressed && { transform: [{ scale: 0.98 }] }]}>
                <Text style={styles.buttonText}>OK</Text>
              </Pressable>
            </View>
          )}
        </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function BackButton({ onPress, label, disabled }: { onPress: () => void; label: string; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={10} style={[styles.backBtn, disabled && { opacity: 0.4 }]} accessibilityLabel={label}>
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path d="M19 12H5" stroke="#6b7280" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        <Path d="m11 18-6-6 6-6" stroke="#6b7280" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </Pressable>
  );
}

/** Same as the login ErrorLine */
function ErrorLine({ error, center }: { error: string; center?: boolean }) {
  return (
    <View style={[styles.errorRow, center && { justifyContent: 'center' }]}>
      <Svg width={14} height={14} viewBox="0 0 20 20">
        <Path fill="#ef4444" fillRule="evenodd" clipRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" />
      </Svg>
      <Text style={styles.error}>{error}</Text>
    </View>
  );
}

function RedButton({ label, loading, disabled, onPress }: { label: string; loading: boolean; disabled?: boolean; onPress: () => void }) {
  const off = loading || disabled;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      android_ripple={{ color: 'rgba(255,255,255,0.3)' }}
      style={({ pressed }) => [styles.button, off && { opacity: 0.55 }, pressed && { transform: [{ scale: 0.98 }] }]}
    >
      {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{label}</Text>}
    </Pressable>
  );
}

// Matches the login screen
const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(10,6,22,0.85)' },
  scroll: { flexGrow: 1, paddingHorizontal: 16, alignItems: 'center' },
  cardShadow: { width: '100%', maxWidth: 360, backgroundColor: '#fff', borderRadius: 16, ...shadow(12) },
  card: { width: '100%', backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden' },
  section: { padding: 24, gap: 20 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: -12 },
  backBtn: { width: 36, height: 36, marginLeft: -8, marginTop: -4, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  iconWrap: { alignSelf: 'center', width: 56, height: 56, borderRadius: 28, backgroundColor: '#fee2e2', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontFamily: fonts.semibold, color: '#111827' },
  sub: { fontSize: 14, fontFamily: fonts.regular, color: '#6b7280' },
  body: { fontSize: 14, lineHeight: 21, fontFamily: fonts.regular, color: '#4b5563' },
  strong: { fontFamily: fonts.semibold, color: '#111827' },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  error: { flexShrink: 1, fontSize: 12, fontFamily: fonts.semibold, color: '#ef4444' },
  button: { height: 48, borderRadius: 10, backgroundColor: RED, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  buttonText: { color: '#fff', fontSize: 15, fontFamily: fonts.semibold },
  cancel: { fontSize: 14, fontFamily: fonts.semibold, color: '#6b7280' },
  muted: { fontSize: 14, fontFamily: fonts.regular, color: '#9ca3af', textAlign: 'center' },
  link: { fontSize: 14, fontFamily: fonts.semibold, color: '#0b4aa2' },
});

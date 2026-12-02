import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { AlertCircle, CheckCircle2, X } from 'lucide-react-native';
import { fonts } from '@/lib/fonts';
import { events } from '@/lib/events';
import { usePresence, shadow } from '@/components/ui';
import { reportJob, useReportJob, type ReportState } from './reportJob';

/**
 * Card above the nav bar for the "Get report" PDF: generating (moving bar, Cancel), saved
 * (Open / Share, closes by itself after 6s), or failed (Retry / Upgrade).
 * It sits on the screen, not in the map popup: a map Marker takes only one tap for the whole card.
 */

const AUTO_CLOSE_MS = 6000;
const SWIPE_OUT = 90;

const ERROR_TEXT: Record<string, string> = {
  DOWNLOAD_FAILED: "Couldn't generate the report",
  REQUIRES_PLAN: "Your plan doesn't include reports",
  FREE_TRIAL_EXPIRED: 'Your free trial has ended',
};

export function ReportStatusCard({ bottom }: { bottom: number }) {
  const job = useReportJob();
  const visible = job.status !== 'idle';
  const { mounted, anim } = usePresence(visible);
  // Keeps the last state on screen while the card fades out
  const [shown, setShown] = useState<ReportState>(job);
  if (visible && shown !== job) setShown(job);

  // Saved → closes by itself
  useEffect(() => {
    if (job.status !== 'done') return;
    const t = setTimeout(() => reportJob.dismiss(), AUTO_CLOSE_MS);
    return () => clearTimeout(t);
  }, [job]);

  // Swipe sideways to close (not while generating; Cancel does that)
  const [dx] = useState(() => new Animated.Value(0));
  const [pan] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => {
      const st = reportJob.get().status;
      return (st === 'done' || st === 'error') && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy);
    },
    onPanResponderMove: (_, g) => dx.setValue(g.dx),
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > SWIPE_OUT) {
        Animated.timing(dx, { toValue: Math.sign(g.dx) * 400, duration: 160, useNativeDriver: true }).start(() => reportJob.dismiss());
      } else {
        Animated.spring(dx, { toValue: 0, useNativeDriver: true }).start();
      }
    },
  }));
  useEffect(() => { if (visible) dx.setValue(0); }, [visible, job.status, dx]);

  if (!mounted || shown.status === 'idle') return null;

  return (
    <Animated.View {...pan.panHandlers} style={[s.card, { bottom, opacity: anim, transform: [
      { translateX: dx },
      { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
    ] }]}>
      {shown.status === 'running' && <Running job={shown} />}
      {shown.status === 'done' && <Done job={shown} />}
      {shown.status === 'error' && <Failed job={shown} />}
    </Animated.View>
  );
}

function Running({ job }: { job: Extract<ReportState, { status: 'running' }> }) {
  return (
    <>
      <View style={s.row}>
        <ActivityIndicator size="small" color="#7c3aed" />
        <View style={s.texts}>
          <Text style={s.title}>Generating report</Text>
          <Text style={s.sub} numberOfLines={1}>
            {job.slow ? 'This is taking longer than usual' : `${job.label} · usually 10–20 sec`}
          </Text>
        </View>
        {!job.slow && <TextButton label="Cancel" onPress={reportJob.cancel} />}
      </View>
      <MovingBar />
      {job.slow && (
        <View style={s.actions}>
          <TextButton label="Keep waiting" onPress={reportJob.keepWaiting} />
          <TextButton label="Cancel" onPress={reportJob.cancel} />
        </View>
      )}
    </>
  );
}

function Done({ job }: { job: Extract<ReportState, { status: 'done' }> }) {
  const title = job.savedIn ? `Saved to ${job.savedIn}` : 'Report ready';

  const open = async () => {
    try {
      await (job.saved ?? job.cache).preview({ mimeType: 'application/pdf', title: job.fileName });
    } catch {
      // No PDF viewer on the phone: the share sheet still lets the user send or save it
      share();
    }
  };
  const share = () => {
    Sharing.shareAsync(job.cache.uri, { mimeType: 'application/pdf', dialogTitle: job.fileName }).catch(() => {});
  };

  return (
    <>
      <View style={s.row}>
        <CheckCircle2 size={22} color="#16a34a" strokeWidth={2.2} />
        <View style={s.texts}>
          <Text style={s.title} numberOfLines={1}>{title}</Text>
          <Text style={s.sub} numberOfLines={1}>{job.fileName}</Text>
        </View>
        <CloseButton />
      </View>
      <View style={s.actions}>
        <TextButton label="Open" onPress={open} strong />
        <TextButton label="Share" onPress={share} />
      </View>
    </>
  );
}

function Failed({ job }: { job: Extract<ReportState, { status: 'error' }> }) {
  const locked = job.code !== 'DOWNLOAD_FAILED';
  return (
    <>
      <View style={s.row}>
        <AlertCircle size={22} color="#ef4444" strokeWidth={2.2} />
        <View style={s.texts}>
          <Text style={s.title}>{ERROR_TEXT[job.code] ?? ERROR_TEXT.DOWNLOAD_FAILED}</Text>
          <Text style={s.sub} numberOfLines={1}>{job.label}</Text>
        </View>
        <CloseButton />
      </View>
      <View style={s.actions}>
        {locked
          ? <TextButton label="Upgrade" strong onPress={() => { reportJob.dismiss(); events.openPayment.emit(); }} />
          : <TextButton label="Retry" strong onPress={reportJob.retry} />}
      </View>
    </>
  );
}

/** Indeterminate progress: a segment sliding across the track (the server sends no progress) */
function MovingBar() {
  const [w, setW] = useState(0);
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [t]);
  const seg = w * 0.35;
  return (
    <View style={s.track} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <Animated.View style={[s.segment, { width: seg, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-seg, w] }) }] }]} />
      )}
    </View>
  );
}

function TextButton({ label, onPress, strong, disabled }: { label: string; onPress: () => void; strong?: boolean; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={6}
      style={({ pressed }) => [s.btn, strong && s.btnStrong, (pressed || disabled) && { opacity: 0.6 }]}>
      <Text style={[s.btnText, strong && s.btnTextStrong]}>{label}</Text>
    </Pressable>
  );
}

function CloseButton() {
  return (
    <Pressable onPress={reportJob.dismiss} hitSlop={10} accessibilityLabel="Close" style={s.close}>
      <X size={16} color="#6b7280" />
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    position: 'absolute', left: 12, right: 12, zIndex: 65, ...shadow(22),
    backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, gap: 10,
    borderWidth: 1, borderColor: 'rgba(0,0,0,0.06)',
    boxShadow: '0px 8px 24px rgba(20,24,40,0.18)',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  texts: { flex: 1, gap: 2 },
  title: { fontSize: 14, fontFamily: fonts.bold, color: '#1f2330' },
  sub: { fontSize: 12, fontFamily: fonts.regular, color: '#6b7280' },
  track: { height: 4, borderRadius: 2, backgroundColor: '#ede9fe', overflow: 'hidden' },
  segment: { position: 'absolute', top: 0, bottom: 0, borderRadius: 2, backgroundColor: '#7c3aed' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  btn: { height: 34, paddingHorizontal: 14, borderRadius: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#e5e7eb' },
  btnStrong: { backgroundColor: '#7c3aed', borderColor: '#7c3aed' },
  btnText: { fontSize: 13, fontFamily: fonts.bold, color: '#374151' },
  btnTextStrong: { color: '#fff' },
  close: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f3f4f6' },
});

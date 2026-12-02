import { useState } from 'react';
import { Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Info, Link2, MapPin, MessageCircle, Share2, X } from 'lucide-react-native';
import { C, shadow } from '@/components/ui';
import { fonts } from '@/lib/fonts';

// Google Maps expects latitude first
export const googleMapsLink = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;

export function ShareLocationCard({ lat, lng, onClose }: { lat: number; lng: number; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const link = googleMapsLink(lat, lng);

  const copy = async () => {
    await Clipboard.setStringAsync(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const targets = [
    { label: 'Google Maps', icon: <MapPin size={18} color="#1a73e8" />, bg: '#e8f0fe', onPress: () => Linking.openURL(link) },
    {
      label: 'WhatsApp', icon: <MessageCircle size={18} color="#15803d" />, bg: '#e7f8ee',
      onPress: () => Linking.openURL(`whatsapp://send?text=${encodeURIComponent(link)}`)
        .catch(() => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(link)}`)),
    },
    { label: 'More…', icon: <Share2 size={18} color="#7c3aed" />, bg: '#f3effe', onPress: () => Share.share({ message: link, title: 'Plot location' }) },
  ];

  return (
    <View style={s.card}>
      <View style={s.head}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.title}>Share this location</Text>
          <Text style={s.sub}>Anyone with the link can open it in Google Maps</Text>
        </View>
        <Pressable onPress={onClose} hitSlop={8} style={s.close} accessibilityLabel="Close share"><X size={14} color="#475569" /></Pressable>
      </View>

      <View style={s.linkRow}>
        <Link2 size={16} color={C.faint} />
        <Text style={s.link} numberOfLines={1}>{link.replace('https://www.', '')}</Text>
        <Pressable onPress={copy} style={[s.copy, { backgroundColor: copied ? '#22c55e' : '#9333ea' }]}>
          <Text style={s.copyText}>{copied ? 'Copied' : 'Copy link'}</Text>
        </Pressable>
      </View>

      <View style={s.targets}>
        {targets.map((t) => (
          <Pressable key={t.label} onPress={t.onPress} style={s.target}>
            <View style={[s.targetIcon, { backgroundColor: t.bg }]}>{t.icon}</View>
            <Text style={s.targetText}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={s.note}>
        <Info size={14} color={C.faint} />
        <Text style={s.noteText}>Shares the map point only. Owner and rate details stay private.</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 16, padding: 16, gap: 14, ...shadow(4) },
  close: { width: 28, height: 28, borderRadius: 8, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { fontSize: 15, fontFamily: fonts.extrabold, color: '#1e293b' },
  sub: { fontSize: 12, color: '#64748b', fontFamily: fonts.regular },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingLeft: 12, paddingRight: 6, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, backgroundColor: '#f8fafc' },
  link: { flex: 1, fontSize: 13, color: '#475569', fontFamily: fonts.regular },
  copy: { height: 32, paddingHorizontal: 12, borderRadius: 8, justifyContent: 'center' },
  copyText: { color: '#fff', fontSize: 12, fontFamily: fonts.extrabold },
  targets: { flexDirection: 'row', gap: 8 },
  target: { flex: 1, height: 76, borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 6 },
  targetIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  targetText: { fontSize: 12, fontFamily: fonts.bold, color: '#334155' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#f1f5f9' },
  noteText: { flex: 1, fontSize: 11, lineHeight: 15, color: '#64748b', fontFamily: fonts.regular },
});

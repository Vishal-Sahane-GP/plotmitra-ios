import { useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { usePresence, useBackClose } from '@/components/ui';
import { Gradient } from '@/components/Gradient';
import { fonts } from '@/lib/fonts';
import { PLU_LEGEND, RP_LEGEND } from '@/map/layers';
import { useMapState } from '@/map/MapContext';

export function Legend({ visible, onClose, bottom }: { visible: boolean; onClose: () => void; bottom: number }) {
  const { visibility, dpVisible } = useMapState();
  const { mounted, anim } = usePresence(visible);
  useBackClose(visible, onClose);
  const [tab, setTab] = useState<'plu' | 'rp'>('plu');
  if (!mounted) return null;

  const showPlu = visibility.plu && dpVisible;
  const showRp = visibility.rp;
  const effective = showPlu && showRp ? tab : showPlu ? 'plu' : 'rp';
  const colors = effective === 'plu' ? PLU_LEGEND : RP_LEGEND;
  const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [-280, 0] });

  return (
    <Animated.View style={[s.panel, { bottom, opacity: anim, transform: [{ translateX }] }]}>
      {/* Tail pointing down at the Legend button */}
      <View style={s.tail} />
      <View style={s.inner}>
      <View style={s.header}>
        <Gradient />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 16, color: '#fff' }}>🗺️</Text>
          <Text style={s.title}>Legend</Text>
        </View>
        <Pressable onPress={onClose} hitSlop={10}><X size={16} color="#fff" strokeWidth={2.5} /></Pressable>
      </View>
      {showPlu && showRp && (
        <View style={s.tabs}>
          {([['plu', 'Land Use'], ['rp', 'Regional']] as const).map(([id, label]) => (
            <Pressable key={id} onPress={() => setTab(id)} style={[s.tab, tab === id && s.tabActive]}>
              <Text style={[s.tabText, tab === id && { color: '#9333ea' }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {!(showPlu && showRp) && (showPlu || showRp) && (
        <Text style={s.sub}>{effective === 'plu' ? 'Land Use Zones' : 'Regional Plan'}</Text>
      )}
      {!showPlu && !showRp ? (
        <Text style={s.empty}>Enable Land Use or Regional Plan layer to see legend</Text>
      ) : (
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingVertical: 8, paddingHorizontal: 12 }}>
          {Object.entries(colors).map(([zone, color]) => (
            <View key={zone} style={s.row}>
              <View style={[s.swatch, { backgroundColor: color, borderColor: color === '#ffffff' || color === '#fdf02a' ? '#d1d5db' : 'rgba(0,0,0,0.1)' }]} />
              <Text style={s.zone}>{zone}</Text>
            </View>
          ))}
        </ScrollView>
      )}
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  // web: fixed, bottom 6.2rem, left 0.75rem, 260 wide, purple-tinted border
  panel: { position: 'absolute', left: 12, width: 260, maxHeight: '60%', zIndex: 46, elevation: 12 },
  inner: { backgroundColor: 'rgba(255,255,255,0.97)', borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(168,85,247,0.2)', flexShrink: 1 },
  tail: {
    position: 'absolute', bottom: -8, left: 20, width: 0, height: 0, zIndex: 2,
    borderLeftWidth: 8, borderRightWidth: 8, borderTopWidth: 8,
    borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#fff',
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8, overflow: 'hidden' },
  title: { fontSize: 14, fontFamily: fonts.bold, color: '#fff' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  tab: { flex: 1, paddingVertical: 8, alignItems: 'center' },
  tabActive: { borderBottomWidth: 2, borderBottomColor: '#a855f7', backgroundColor: '#faf5ff' },
  tabText: { fontSize: 11, fontFamily: fonts.bold, color: '#9ca3af' },
  sub: { paddingHorizontal: 16, paddingVertical: 8, fontSize: 11, fontFamily: fonts.semibold, color: '#9333ea', borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  empty: { padding: 24, fontSize: 12, color: '#9ca3af', textAlign: 'center', fontFamily: fonts.regular },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 8 },
  swatch: { width: 15, height: 15, borderRadius: 3, borderWidth: 1.5 },
  zone: { flex: 1, fontSize: 12, color: '#374151', fontFamily: fonts.semibold },
});

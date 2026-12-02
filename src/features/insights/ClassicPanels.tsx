import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { ChevronDown } from 'lucide-react-native';
import { Gradient } from '@/components/Gradient';
import { fonts } from '@/lib/fonts';
import { isLockError } from '@/lib/planRequest';
import { useCachedRequest } from '@/lib/useCachedRequest';
import { shadow } from '@/components/ui';
import {
  fetchOwners, fetchRates, fetchRisks, fetchZone, financialYears, ownersKey, ratesKey, risksKey, zoneKey,
  type Geometry, type ParcelInfo,
} from './requests';

// The Land Insights accordions as they look in the Play Store app (plotmitrafront `version1`:
// KMLComponents/Ownerinfopanel.jsx, ReadyReckonerRatePanel.jsx + YearPill.jsx, AffectedLayerPanel.jsx).
// Same requests as the Insights page panels (Panels.tsx); only the look differs.

/** DP / RP zone at a geometry (shared, cached) */
export const useZone = (geometry: Geometry | null) =>
  useCachedRequest<any>(zoneKey(geometry), () => fetchZone(geometry!));

const inr = (v: unknown) => Number(v).toLocaleString('en-IN');


function GradientButton({ label, onPress, style }: { label: string; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.gradBtn, pressed && { opacity: 0.85 }, style]}>
      <Gradient />
      <Text style={s.gradBtnText}>{label}</Text>
    </Pressable>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <View style={s.loading}>
      <ActivityIndicator size="small" color="#9333ea" />
      <Text style={s.muted}>{text}</Text>
    </View>
  );
}

function Locked({ error, what, onUpgrade }: { error: string; what: string; onUpgrade?: () => void }) {
  return (
    <View style={s.state}>
      <Text style={{ fontSize: 20 }}>🔒</Text>
      <Text style={s.stateTitle}>{error === 'FREE_TRIAL_EXPIRED' ? 'Free Trial Ended' : 'Premium Feature'}</Text>
      <Text style={s.stateText}>Upgrade to view {what}</Text>
      <GradientButton label="Upgrade to Pro 👑" onPress={onUpgrade} style={{ marginTop: 4 }} />
    </View>
  );
}

function Failed({ title, text }: { title: string; text: string }) {
  return (
    <View style={s.state}>
      <Text style={{ fontSize: 20 }}>⚠️</Text>
      <Text style={s.failTitle}>{title}</Text>
      <Text style={s.stateText}>{text}</Text>
    </View>
  );
}

const Empty = ({ children }: { children: ReactNode }) => (
  <View style={{ paddingVertical: 12 }}><Text style={[s.muted, { textAlign: 'center' }]}>{children}</Text></View>
);

/** "District: Pune · Taluka: Haveli · Village: … · Gut: 12" on one wrapping line */
function LocationLine({ items, tail }: { items: [string, unknown][]; tail?: ReactNode }) {
  return (
    <Text style={s.locLine}>
      {items.map(([label, value], i) => (
        <Text key={label}>
          {i > 0 && <Text style={s.dot}>  ·  </Text>}
          <Text style={s.locLabel}>{label}: </Text>
          <Text style={label === 'Gut' ? s.locGut : s.locValue}>{value != null && value !== '' ? String(value) : '—'}</Text>
        </Text>
      ))}
      {tail}
    </Text>
  );
}

// ── 👤 Owner Info ────────────────────────────────────────────────────────────
export function ClassicOwners({ info, onUpgrade }: { info: ParcelInfo | null; onUpgrade?: () => void }) {
  const key = ownersKey(info);
  const { data, error, loading } = useCachedRequest<any>(key, () => fetchOwners(info!));
  if (!key) return <Empty>No data available</Empty>;
  if (loading) return <Loading text="Fetching land records..." />;
  if (error) {
    return isLockError(error)
      ? <Locked error={error} what="owner info" onUpgrade={onUpgrade} />
      : <Failed title="No records found" text="Owner data not available for this location" />;
  }
  if (!data) return <Empty>No data available</Empty>;

  const owners: any[] = (data.owners ?? []).filter((o: any) => o.owner_name !== 'No Owner');
  return (
    <View style={{ gap: 8, paddingVertical: 4 }}>
      <LocationLine items={[['District', data.district], ['Taluka', data.taluka], ['Village', data.village], ['Gut', data.gut]]} />
      {owners.length === 0 ? <Empty>No owner records found</Empty> : (
        <ScrollView style={{ maxHeight: 150 }} nestedScrollEnabled contentContainerStyle={{ gap: 4 }}>
          {owners.map((o, i) => (
            <View key={i} style={s.ownerRow}>
              <View style={s.ownerNum}>
                <Gradient from="#9333ea" to="#ec4899" />
                <Text style={s.ownerNumText}>{i + 1}</Text>
              </View>
              <Text style={s.ownerName}>{o.owner_name}</Text>
              {o.area != null && <Text style={[s.badge, s.badgePurple]}>{Number(o.area).toFixed(2)} Ha</Text>}
              {!!o.hissa && <Text style={[s.badge, s.badgeOrange]}>{o.hissa}</Text>}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

// ── 📊 Ready Reckoner Rate ───────────────────────────────────────────────────
/** "📅 2026-2027 ▾" pill with the year list (web: YearPill.jsx) */
function YearPill({ value, years, onChange }: { value: string; years: string[]; onChange: (y: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={s.pill}>
        <Text style={s.pillText}>📅</Text>
        <Text style={s.pillText}>{value}</Text>
        <ChevronDown size={12} color="#7c3aed" style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.backdrop} onPress={() => setOpen(false)}>
          {/* iPhone: shadow on this wrapper — the inner view clips its corners, which hides its own shadow */}
          <View style={s.yearListShadow}>
          <View style={s.yearList}>
            <ScrollView>
              {years.map((y) => (
                <Pressable key={y} onPress={() => { onChange(y); setOpen(false); }}
                  style={[s.yearItem, y === value && { backgroundColor: '#f3e8ff' }]}>
                  <Text style={[s.yearItemText, y === value && { color: '#7c3aed' }]}>{y}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

export function ClassicRates({ info, onUpgrade }: { info: ParcelInfo | null; onUpgrade?: () => void }) {
  const [years] = useState(() => financialYears());
  const [year, setYear] = useState(years[0]);
  const key = ratesKey(info, year);
  const { data, error, loading } = useCachedRequest<any>(key, () => fetchRates(info!, year));

  const yearRow = (
    <View style={s.yearRow}>
      <Text style={s.yearLabel}>Year</Text>
      <YearPill value={year} years={years} onChange={setYear} />
    </View>
  );

  let body: ReactNode;
  if (!key) body = <Empty>No data available</Empty>;
  else if (loading) body = <Loading text="Fetching rates..." />;
  else if (error) {
    body = isLockError(error)
      ? <Locked error={error} what="rates" onUpgrade={onUpgrade} />
      : <Failed title="No rates found" text="Rate data not available for this location" />;
  } else if (!data) body = <Empty>No data available</Empty>;
  else {
    const urban: any[] = data.urban_rates ?? [];
    const rural: any[] = data.rural_rates ?? [];
    const inf: any[] = data.inf_rates ?? [];
    body = (
      <View style={{ gap: 8 }}>
        <LocationLine
          items={[['District', data.district], ['Taluka', data.taluka], ['Village', data.village_matched], ...(data.survey_no ? [['Gut', data.survey_no] as [string, unknown]] : [])]}
          tail={!data.survey_no ? <Text><Text style={s.dot}>  ·  </Text><Text style={s.villageLevel}>Village-level rates</Text></Text> : undefined} />
        {!urban.length && !rural.length && !inf.length ? <Empty>No rates found for this location</Empty> : (
          <ScrollView style={{ maxHeight: 120 }} nestedScrollEnabled contentContainerStyle={{ gap: 6 }}>
            {urban.map((r, i) => (
              <View key={`u${i}`} style={s.rateCard}>
                <Text style={s.rateTitle}>{r.subdivision}</Text>
                <View style={s.rateWrap}>
                  {([['Open Land', r.open_land], ['Residential', r.residential], ['Office', r.office], ['Shop', r.shop], ['Industrial', r.industrial]] as const)
                    .filter(([, v]) => Number(v) > 0)
                    .map(([label, v]) => (
                      <Text key={label} style={s.rateLabel}>{label}:<Text style={s.rateValue}>₹{inr(v)}</Text></Text>
                    ))}
                </View>
              </View>
            ))}
            {rural.map((r, i) => (
              <View key={`r${i}`} style={s.rateCard}>
                <Text style={s.rateTitle}>{r.assessment_type}</Text>
                <View style={s.rateBetween}>
                  <Text style={s.rateRange}>{r.assessment_range}</Text>
                  <Text style={s.rateValue}>₹{inr(r.rate)}/{r.unit}</Text>
                </View>
              </View>
            ))}
            {inf.map((r, i) => (
              <View key={`i${i}`} style={[s.rateCard, s.rateBetween, { paddingVertical: 6 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.rateTitle}>{r.location}</Text>
                  <Text style={s.rateRange}>{r.subdivision} · {r.division_no}</Text>
                </View>
                <Text style={[s.badge, s.badgePurple, { fontSize: 10 }]}>₹{inr(r.rate)}/{r.unit}</Text>
              </View>
            ))}
          </ScrollView>
        )}
      </View>
    );
  }

  return <View style={{ paddingVertical: 4 }}>{yearRow}{body}</View>;
}

// ── 🗂️ Affected Layer ───────────────────────────────────────────────────────
export function ClassicRisks({ geometry, onUpgrade }: { geometry: Geometry | null; onUpgrade?: () => void }) {
  const key = risksKey(geometry);
  const { data, error, loading } = useCachedRequest<any>(key, () => fetchRisks(geometry!));
  const [expanded, setExpanded] = useState<number | null>(null);
  if (!key) return <Empty>No data available</Empty>;
  if (loading) return <Loading text="Checking affected layers..." />;
  if (error) {
    return isLockError(error)
      ? <Locked error={error} what="affected layers" onUpgrade={onUpgrade} />
      : <Failed title="Could not load layers" text={error} />;
  }
  if (!data) return <Empty>No data available</Empty>;
  if (data.layers_matched === 0) {
    return (
      <View style={[s.state, { gap: 2 }]}>
        <Text style={{ fontSize: 24 }}>✅</Text>
        <Text style={[s.muted, { color: '#6b7280', marginTop: 4 }]}>No affected layers found</Text>
        <Text style={s.small}>{data.layers_checked} layers checked</Text>
      </View>
    );
  }

  return (
    <ScrollView style={{ maxHeight: 220, marginVertical: 4 }} nestedScrollEnabled contentContainerStyle={{ gap: 6 }}>
      {(data.results ?? []).map((r: any, i: number) => {
        const open = expanded === i;
        return (
          <View key={i} style={s.layer}>
            <Pressable onPress={() => setExpanded(open ? null : i)} style={({ pressed }) => [s.layerHead, pressed && { backgroundColor: '#f3f4f6' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <Text style={s.layerName}>{r.layer}</Text>
                <Text style={[s.badge, s.badgeRed]}>{r.count}</Text>
              </View>
              <ChevronDown size={12} color="#9ca3af" style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
            </Pressable>
            {open && (
              <View style={{ paddingHorizontal: 8, paddingVertical: 6, gap: 4 }}>
                {(r.features ?? []).map((f: Record<string, unknown>, j: number) => {
                  // Non-empty values; keys that differ only in case are shown once
                  const seen = new Set<string>();
                  const rows = Object.entries(f).filter(([k, v]) => {
                    if (v === null || v === undefined || v === '') return false;
                    const lk = k.toLowerCase();
                    if (seen.has(lk)) return false;
                    seen.add(lk);
                    return true;
                  });
                  return (
                    <View key={j} style={s.feature}>
                      {rows.map(([k, v]) => (
                        <Text key={k} style={s.featureText}>
                          <Text style={{ textTransform: 'capitalize' }}>{k.replace(/_/g, ' ')}: </Text>
                          <Text style={s.featureValue}>{String(v)}</Text>
                        </Text>
                      ))}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  loading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 20 },
  muted: { fontSize: 12, color: '#9ca3af', fontFamily: fonts.regular },
  small: { fontSize: 10, color: '#9ca3af', fontFamily: fonts.regular },
  state: { alignItems: 'center', gap: 6, paddingVertical: 12 },
  stateTitle: { fontSize: 12, fontFamily: fonts.semibold, color: '#374151' },
  stateText: { fontSize: 11, color: '#9ca3af', fontFamily: fonts.regular, textAlign: 'center' },
  failTitle: { fontSize: 12, fontFamily: fonts.semibold, color: '#f87171' },
  gradBtn: { overflow: 'hidden', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 6, alignItems: 'center', justifyContent: 'center' },
  gradBtnText: { fontSize: 12, fontFamily: fonts.bold, color: '#fff' },

  locLine: { fontSize: 10, lineHeight: 16, paddingHorizontal: 4, fontFamily: fonts.regular },
  locLabel: { color: '#4b5563', fontFamily: fonts.regular },
  locValue: { color: '#374151', fontFamily: fonts.bold },
  locGut: { color: '#9333ea', fontFamily: fonts.bold },
  dot: { color: '#d1d5db' },
  villageLevel: { color: '#d97706', fontFamily: fonts.bold },

  ownerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: '#f3f4f6' },
  ownerNum: { width: 16, height: 16, borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  ownerNumText: { fontSize: 8, fontFamily: fonts.bold, color: '#fff' },
  ownerName: { flex: 1, fontSize: 11, lineHeight: 14, fontFamily: fonts.semibold, color: '#1f2937' },
  badge: { fontSize: 9, fontFamily: fonts.bold, paddingHorizontal: 4, paddingVertical: 1, borderRadius: 999, borderWidth: 1, overflow: 'hidden' },
  badgePurple: { backgroundColor: '#faf5ff', color: '#9333ea', borderColor: '#f3e8ff' },
  badgeOrange: { backgroundColor: '#fff7ed', color: '#ea580c', borderColor: '#ffedd5' },
  badgeRed: { backgroundColor: '#fef2f2', color: '#ef4444', borderColor: '#fee2e2' },

  yearRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingBottom: 8 },
  yearLabel: { fontSize: 10, fontFamily: fonts.bold, color: '#6b7280' },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999,
    backgroundColor: 'rgba(168,85,247,0.1)', borderWidth: 1, borderColor: 'rgba(168,85,247,0.35)',
  },
  pillText: { fontSize: 12, fontFamily: fonts.bold, color: '#7c3aed' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.2)', justifyContent: 'center', paddingHorizontal: 48 },
  yearListShadow: { maxHeight: 300, backgroundColor: '#fff', borderRadius: 12, ...shadow(12) },
  yearList: { maxHeight: 300, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#f3f4f6', overflow: 'hidden' },
  yearItem: { paddingHorizontal: 12, paddingVertical: 10 },
  yearItemText: { fontSize: 14, fontFamily: fonts.semibold, color: '#374151' },

  rateCard: { padding: 8, gap: 4, borderRadius: 8, borderWidth: 1, borderColor: '#f3f4f6', backgroundColor: '#f9fafb' },
  rateTitle: { fontSize: 10, lineHeight: 13, fontFamily: fonts.bold, color: '#374151' },
  rateWrap: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2 },
  rateLabel: { fontSize: 10, fontFamily: fonts.bold, color: '#4b5563' },
  rateValue: { fontSize: 10, fontFamily: fonts.bold, color: '#9333ea' },
  rateBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rateRange: { fontSize: 9, color: '#9ca3af', fontFamily: fonts.regular },

  layer: { borderWidth: 1, borderColor: '#f3f4f6', borderRadius: 8, overflow: 'hidden' },
  layerHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingVertical: 6, backgroundColor: '#f9fafb' },
  layerName: { fontSize: 10, fontFamily: fonts.bold, color: '#374151' },
  feature: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: '#f3f4f6', backgroundColor: '#fff' },
  featureText: { fontSize: 10, color: '#4b5563', fontFamily: fonts.regular },
  featureValue: { fontFamily: fonts.bold, color: '#374151' },
});

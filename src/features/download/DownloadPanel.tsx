import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// ChevronDown is only used by the "Select Dropdown" mode (off): add it back here when turning it on
import { Check, ChevronLeft, ChevronRight, Download, MapPin, MousePointer, X } from 'lucide-react-native';
import { Button, C, Handle, Sheet } from '@/components/ui';
import { Gradient } from '@/components/Gradient';
import { LoginGate } from '@/features/insights/LandInsightsSheet';
import { fonts } from '@/lib/fonts';
import { events } from '@/lib/events';
import { errorCode } from '@/lib/planRequest';
import { useAuth } from '@/auth/AuthContext';
import { useMapState } from '@/map/MapContext';
import { downloadPlotFile, FILE_TYPES, type FileKind } from '@/features/plot/usePlotDownload';

const LOOKUP = 'https://plotmitra.geopulsea.com/api/api/features/lookup';
type Plot = { district: string; taluka: string; village: string; gut: string };

const lookup = async (q: Record<string, string>) => {
  const res = await fetch(`${LOOKUP}?${new URLSearchParams(q)}`);
  return res.json();
};

/** Center of a (Multi)Polygon's bounding box */
function bboxCenter(geometry: any): [number, number] | null {
  const flat: number[] = (geometry?.coordinates ?? []).flat(4);
  if (flat.length < 2) return null;
  const lngs = flat.filter((_, i) => i % 2 === 0);
  const lats = flat.filter((_, i) => i % 2 === 1);
  return [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2];
}

/** Mobile panel of the web app: covers the nav bar from the bottom of the screen (fixed bottom-0, max 85% high) */
export function DownloadPanel() {
  const m = useMapState();
  const insets = useSafeAreaInsets();
  const { isLoggedIn } = useAuth();
  const open = m.tool === 'download';
  const [mode, setMode] = useState<'map' | 'dropdown'>('map');
  const [step, setStep] = useState<1 | 2>(1);
  const [plot, setPlot] = useState<Plot>({ district: '', taluka: '', village: '', gut: '' });
  // "Select Dropdown" mode is turned off (user's choice, 2026-12-01); its code is kept below in comments.
  // const [lists, setLists] = useState<{ districts: string[]; talukas: string[]; villages: string[]; guts: string[] }>(
  //   { districts: [], talukas: [], villages: [], guts: [] });
  // const [loadingList, setLoadingList] = useState<string | null>(null);
  const [proceeding, setProceeding] = useState(false);
  const [files, setFiles] = useState<FileKind[]>([]);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setStep(1); setMode('map'); setPlot({ district: '', taluka: '', village: '', gut: '' });
    // setLists((l) => ({ ...l, talukas: [], villages: [], guts: [] }));   // "Select Dropdown" (off)
    setFiles([]); setError(null); setProceeding(false); setDownloading(false);
    m.setSearchMarker(null);
  };

  useEffect(() => {
    if (!open) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Select from map: tap a plot
  useEffect(() => {
    if (!open || mode !== 'map' || !isLoggedIn || step !== 1) return;
    return m.claimPress(async ({ point, lngLat }) => {
      const feats = await m.mapRef.current?.queryRenderedFeatures(point, { layers: ['all_features_fill'] }).catch(() => []);
      const f = feats?.[0];
      if (!f) return;
      const p = f.properties as Record<string, unknown>;
      const sel = { district: String(p.districts ?? '').trim(), taluka: String(p.talukas ?? '').trim(),
        village: String(p.villages ?? '').trim(), gut: String(p.guts ?? '').trim() };
      if (!sel.district || !sel.taluka || !sel.village || !sel.gut) return;
      setPlot(sel); setFiles([]);
      const c = bboxCenter(f.geometry) ?? lngLat;
      m.flyTo(c, 16, 1200);
      m.setSearchMarker({ coord: c, color: C.purple, title: `Gut ${sel.gut}`, subtitle: sel.village, pin: true });
      setStep(2);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, isLoggedIn, step]);

  // ── "Select Dropdown" mode (off): District → Taluka → Village → Gut lists from /features/lookup ──
  // // Dropdown cascade
  // useEffect(() => {
  //   if (!open || !isLoggedIn || mode !== 'dropdown' || lists.districts.length) return;
  //   setLoadingList('district');
  //   lookup({}).then((d) => setLists((l) => ({ ...l, districts: d.districts || [] }))).catch(() => {}).finally(() => setLoadingList(null));
  // }, [open, isLoggedIn, mode, lists.districts.length]);
  //
  // const pick = async (level: keyof Plot, value: string) => {
  //   if (level === 'district') {
  //     setPlot({ district: value, taluka: '', village: '', gut: '' });
  //     setLists((l) => ({ ...l, talukas: [], villages: [], guts: [] }));
  //     setLoadingList('taluka');
  //     const d = await lookup({ district: value }).catch(() => ({}));
  //     setLists((l) => ({ ...l, talukas: d.talukas || [] }));
  //   } else if (level === 'taluka') {
  //     setPlot((p) => ({ ...p, taluka: value, village: '', gut: '' }));
  //     setLists((l) => ({ ...l, villages: [], guts: [] }));
  //     setLoadingList('village');
  //     const d = await lookup({ district: plot.district, taluka: value }).catch(() => ({}));
  //     setLists((l) => ({ ...l, villages: d.villages || [] }));
  //   } else if (level === 'village') {
  //     setPlot((p) => ({ ...p, village: value, gut: '' }));
  //     setLists((l) => ({ ...l, guts: [] }));
  //     setLoadingList('gut');
  //     const d = await lookup({ district: plot.district, taluka: plot.taluka, village: value }).catch(() => ({}));
  //     setLists((l) => ({ ...l, guts: (d.guts || []).map(String) }));
  //   } else {
  //     setPlot((p) => ({ ...p, gut: value }));
  //   }
  //   setLoadingList(null);
  // };

  const canProceed = !!(plot.district && plot.taluka && plot.village && plot.gut);
  const proceed = async () => {
    if (!canProceed) return;
    setProceeding(true);
    try {
      const geo = await lookup({ ...plot });
      const c = bboxCenter(geo?.features?.[0]?.geometry);
      if (c) {
        m.flyTo(c, 16, 1800);
        m.setSearchMarker({ coord: c, color: C.purple, title: `Gut ${plot.gut}`, subtitle: plot.village, pin: true });
      }
    } catch { /* still allow export */ }
    setProceeding(false);
    setStep(2);
  };

  const exportAll = async () => {
    if (!files.length) return;
    setError(null); setDownloading(true);
    try {
      for (const kind of files) await downloadPlotFile(plot, kind);
    } catch (e) {
      const code = errorCode(e);
      setError(code === 'REQUIRES_PLAN' || code === 'FREE_TRIAL_EXPIRED' ? code : 'DOWNLOAD_FAILED');
    } finally {
      setDownloading(false);
    }
  };

  const close = () => m.setTool('none');
  const upgrade = () => events.openPayment.emit();

  return (
    <Sheet visible={open} onClose={close} bottom={0} backdrop={false} maxHeight="85%" zIndex={60} elevation={20}>
      {/* Mobile header of the web panel: lavender bar, purple icon, step dots */}
      <Handle />
      <View style={s.header}>
        <View style={s.headLeft}>
          {step === 2 && isLoggedIn && (
            <Pressable onPress={reset} hitSlop={10}><ChevronLeft size={18} color="#9ca3af" /></Pressable>
          )}
          <Download size={18} color="#9333ea" />
          <Text style={s.headTitle}>{step === 1 ? 'Export Land Data' : 'Choose Format'}</Text>
        </View>
        <View style={s.headRight}>
          <View style={s.dots}>
            <View style={[s.dot, { backgroundColor: step === 1 ? '#a855f7' : '#e9d5ff' }]} />
            <View style={[s.dot, { backgroundColor: step === 2 ? '#a855f7' : '#e9d5ff' }]} />
          </View>
          <Pressable onPress={close} hitSlop={10} accessibilityLabel="Close"><X size={20} color="#9ca3af" /></Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={[s.body, { paddingBottom: 16 + insets.bottom }]} keyboardShouldPersistTaps="handled">
        {!isLoggedIn ? (
          <LoginGate text="Please login to download land data" items={['Download PDF reports', 'Export KML files', 'CAD file export']}
            onLogin={() => { close(); events.openLogin.emit(); }} />
        ) : step === 1 ? (
          <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {/* "Select Dropdown" button hidden: ['dropdown', 'Select Dropdown', ChevronDown] */}
              {([['map', 'Select from Map', MousePointer]] as const).map(([id, label, Icon]) => {
                const active = mode === id;
                return (
                  <Pressable key={id} onPress={() => setMode(id)} style={[s.mode, active && s.modeActive]}>
                    {active && <Gradient />}
                    <Icon size={14} color={active ? '#fff' : '#6b7280'} />
                    <Text style={[s.modeText, active && { color: '#fff' }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {mode === 'map' && (
              <View style={s.mapHint}>
                <MousePointer size={32} color="#c084fc" />
                <Text style={s.mapHintTitle}>Click on any parcel on the map</Text>
                <Text style={s.mapHintText}>The parcel will be selected automatically</Text>
              </View>
            )}
            {/* "Select Dropdown" mode (off):
            {mode === 'dropdown' && (
              <View style={{ gap: 10 }}>
                <Select label="District" value={plot.district} options={lists.districts} loading={loadingList === 'district'} onPick={(v) => pick('district', v)} />
                <Select label="Taluka" value={plot.taluka} options={lists.talukas} disabled={!plot.district} loading={loadingList === 'taluka'} onPick={(v) => pick('taluka', v)} />
                <Select label="Village" value={plot.village} options={lists.villages} disabled={!plot.taluka} loading={loadingList === 'village'} onPick={(v) => pick('village', v)} />
                <Select label="Gut Number" value={plot.gut} options={lists.guts} disabled={!plot.village} loading={loadingList === 'gut'} onPick={(v) => pick('gut', v)} />
              </View>
            )} */}
            {(() => {
              const live = canProceed && !proceeding;
              const fg = live ? '#fff' : '#9ca3af';
              return (
                <Pressable onPress={proceed} disabled={!live}
                  style={({ pressed }) => [s.dlBtn, { backgroundColor: live ? 'transparent' : '#f3f4f6' }, pressed && { transform: [{ scale: 0.97 }] }]}>
                  {live && <Gradient />}
                  {proceeding && <ActivityIndicator size="small" color={fg} />}
                  <Text style={[s.dlText, { color: fg }]}>{proceeding ? 'Flying to location...' : 'Proceed to Export'}</Text>
                  {!proceeding && <ChevronRight size={16} color={fg} />}
                </Pressable>
              );
            })()}
          </>
        ) : (
          <>
            <View style={s.summary}>
              <MapPin size={14} color={C.purple} />
              <Text style={s.summaryText} numberOfLines={1}>
                <Text style={{ fontFamily: fonts.semibold }}>{plot.village}</Text>
                <Text style={{ color: '#9ca3af' }}> · {plot.taluka} · {plot.district}</Text>
                <Text style={{ color: C.purple, fontFamily: fonts.bold }}> · Gut {plot.gut}</Text>
              </Text>
            </View>
            <Text style={s.formatLabel}>Select File Format</Text>
            <View style={{ flexDirection: 'row', gap: 4, marginTop: -6 }}>
              {(Object.keys(FILE_TYPES) as FileKind[]).map((k) => {
                const on = files.includes(k);
                return (
                  <Pressable key={k} onPress={() => setFiles((f) => (on ? f.filter((x) => x !== k) : [...f, k]))}
                    style={[s.file, on && s.fileOn]}>
                    <View style={[s.check, on && { borderColor: 'transparent' }]}>
                      {on && <Gradient />}
                      {on && <Check size={10} color="#fff" strokeWidth={3} />}
                    </View>
                    <Text style={[s.fileText, on && { color: '#7e22ce' }]}>{FILE_TYPES[k].label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {(error === 'FREE_TRIAL_EXPIRED' || error === 'REQUIRES_PLAN') && (
              <View style={s.errBox}>
                <Text style={{ fontSize: 22 }}>👑</Text>
                <Text style={s.gateTitle}>{error === 'FREE_TRIAL_EXPIRED' ? 'Free Trial Ended' : 'Premium Feature'}</Text>
                <Text style={s.gateText}>
                  {error === 'FREE_TRIAL_EXPIRED' ? "You've used your 5 free downloads. Upgrade to continue." : 'Upgrade to Basic plan to download land data'}
                </Text>
                <Button label="Upgrade Plan 👑" color="#d97706" style={{ alignSelf: 'stretch', height: 42 }} onPress={upgrade} />
              </View>
            )}
            {error === 'DOWNLOAD_FAILED' && (
              <View style={[s.errBox, { backgroundColor: '#fef2f2', borderColor: '#fee2e2' }]}>
                <Text style={s.gateTitle}>⚠️ Download Failed</Text>
                <Text style={s.gateText}>Something went wrong. Please try again.</Text>
              </View>
            )}
            {/* Grey while nothing is selected or downloading (web: bg-gray-100 text-gray-400) */}
            {(() => {
              const live = files.length > 0 && !downloading;
              const fg = live ? '#fff' : '#9ca3af';
              return (
                <Pressable onPress={exportAll} disabled={!live}
                  style={({ pressed }) => [s.dlBtn, { backgroundColor: live ? 'transparent' : '#f3f4f6' }, pressed && { transform: [{ scale: 0.97 }] }]}>
                  {live && <Gradient />}
                  {downloading ? <ActivityIndicator size="small" color={fg} /> : <Download size={16} color={fg} />}
                  <Text style={[s.dlText, { color: fg }]}>
                    {downloading ? 'Downloading...' : `Download Selected (${files.length})`}
                  </Text>
                </Pressable>
              );
            })()}
          </>
        )}
      </ScrollView>
    </Sheet>
  );
}

// "Select Dropdown" mode (off): web FloatingSelect, a field with an inline list (max 180 high) opening under it
/*
function Select({ label, value, options, onPick, disabled, loading }: {
  label: string; value: string; options: string[]; onPick: (v: string) => void; disabled?: boolean; loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ zIndex: open ? 10 : 1 }}>
      <Pressable onPress={() => { if (!disabled && !loading) setOpen((o) => !o); }}
        style={[s.select, { borderColor: open ? '#a855f7' : value ? '#d8b4fe' : '#e5e7eb' }, disabled && { opacity: 0.5 }]}>
        <Text style={[s.selectText, !value && { color: '#9ca3af', fontFamily: fonts.semibold }]} numberOfLines={1}>{value || label}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 8 }}>
          {loading && <ActivityIndicator size="small" color="#c084fc" />}
          <ChevronDown size={16} color="#9ca3af" style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
        </View>
      </Pressable>
      {open && options.length > 0 && (
        <View style={s.dropdown}>
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {options.map((o, i) => (
              <Pressable key={o} onPress={() => { onPick(o); setOpen(false); }}
                style={({ pressed }) => [s.option, i !== options.length - 1 && s.optionSep, (o === value || pressed) && { backgroundColor: '#faf5ff' }]}>
                <Text style={[s.optionText, o === value && { color: '#7e22ce', fontFamily: fonts.semibold }]}>{o}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}
*/

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#f5f3ff' },
  headLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headTitle: { color: '#1f2937', fontSize: 14, fontFamily: fonts.bold },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  body: { padding: 16, gap: 12 },
  gate: { alignItems: 'center', gap: 8, paddingVertical: 16 },
  gateIcon: { width: 56, height: 56, borderRadius: 16, backgroundColor: '#faf5ff', alignItems: 'center', justifyContent: 'center' },
  gateTitle: { fontSize: 14, fontFamily: fonts.semibold, color: '#334155' },
  gateText: { fontSize: 12, color: '#94a3b8', textAlign: 'center', fontFamily: fonts.regular },
  tick: { fontSize: 12, color: '#4b5563', fontFamily: fonts.regular },
  mode: { overflow: 'hidden', flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 9, borderRadius: 12, borderWidth: 2, borderColor: '#e5e7eb' },
  modeActive: { borderColor: 'transparent' },
  modeText: { fontSize: 12, fontFamily: fonts.semibold, color: '#6b7280' },
  mapHint: { alignItems: 'center', gap: 8, paddingVertical: 32, borderRadius: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: '#e9d5ff', backgroundColor: '#faf5ff' },
  mapHintTitle: { fontSize: 14, fontFamily: fonts.semibold, color: '#7e22ce' },
  mapHintText: { fontSize: 12, color: '#c084fc', fontFamily: fonts.regular },
  dropdown: {
    position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4, maxHeight: 180, backgroundColor: '#fff',
    borderRadius: 12, borderWidth: 1, borderColor: '#f3f4f6', elevation: 12, overflow: 'hidden',
  },
  option: { paddingHorizontal: 12, paddingVertical: 8 },
  optionSep: { borderBottomWidth: 1, borderBottomColor: '#f9fafb' },
  optionText: { fontSize: 14, color: '#374151', fontFamily: fonts.regular },
  select: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 46, paddingHorizontal: 12, borderRadius: 12, borderWidth: 2, borderColor: '#e5e7eb', backgroundColor: '#fff' },
  selectText: { flex: 1, fontSize: 14, color: '#1f2937', fontFamily: fonts.semibold },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: 'rgba(168,85,247,0.06)', borderWidth: 1, borderColor: 'rgba(168,85,247,0.15)' },
  summaryText: { flex: 1, fontSize: 12, color: '#4b5563', fontFamily: fonts.regular },
  formatLabel: { fontSize: 10, fontFamily: fonts.bold, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 1 },
  file: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 2, borderColor: '#e5e7eb', backgroundColor: '#f9fafb' },
  fileOn: { borderColor: C.purple, backgroundColor: 'rgba(168,85,247,0.06)' },
  check: { overflow: 'hidden', width: 14, height: 14, borderRadius: 4, borderWidth: 2, borderColor: '#d1d5db', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  fileText: { fontSize: 12, fontFamily: fonts.semibold, color: '#4b5563' },
  dlBtn: { overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 12 },
  dlText: { fontSize: 14, fontFamily: fonts.bold },
  errBox: { alignItems: 'center', gap: 8, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#fef3c7', backgroundColor: '#fffbeb' },
});

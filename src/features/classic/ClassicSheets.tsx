import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Check, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { Sheet, shadow } from '@/components/ui';
import { Gradient } from '@/components/Gradient';
import { useAuth } from '@/auth/AuthContext';
import { API_ROOT } from '@/lib/config';
import { api } from '@/lib/api';
import { fetchBookmarks, removeBookmark, renameBookmark, type Bookmark } from '@/lib/bookmarks';
import { events } from '@/lib/events';
import { fonts } from '@/lib/fonts';
import { isPro } from '@/lib/plans';
import type { LayerVisibility } from '@/map/layers';
import { useMapState } from '@/map/MapContext';
import { LoginGate } from '@/features/insights/LandInsightsSheet';

// The bottom sheets of the Play Store app (plotmitrafront `version1`, MobileInterface.jsx):
// "Development Plans" (DP Layers tab), "My Profile" (☰ in the search bar) and "My Bookmarks" (bookmark button).

/** Shared shell: dimmed backdrop, white sheet up to 82% high, grey handle, light purple title bar */
function ClassicSheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Sheet visible={visible} onClose={onClose} bottom={0} maxHeight="82%" zIndex={60} elevation={26} avoidKeyboard style={{ borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
      <View style={s.handleWrap}><View style={s.handle} /></View>
      <View style={s.header}>
        <Text style={s.title}>{title}</Text>
        <Pressable onPress={onClose} hitSlop={8} style={s.close} accessibilityLabel="Close"><X size={20} color="#4b5563" strokeWidth={2} /></Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 8 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </Sheet>
  );
}

/** Purple checkbox (web: input type=checkbox accent-purple-600) */
function CheckBox({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable onPress={() => onChange(!value)} hitSlop={10}
      style={[s.checkbox, value && { backgroundColor: '#9333ea', borderColor: '#9333ea' }]}>
      {value && <Check size={12} color="#fff" strokeWidth={3.5} />}
    </Pressable>
  );
}

/** Small 32×16 switch used for the overlay sub-layers */
function MiniSwitch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable onPress={() => onChange(!value)} hitSlop={8} style={[s.miniTrack, { backgroundColor: value ? '#a855f7' : '#d1d5db' }]}>
      <View style={[s.miniKnob, { left: value ? 18 : 2 }]} />
    </Pressable>
  );
}

const Swatch = ({ colors, size = 16, radius = 4 }: { colors: string[]; size?: number; radius?: number }) => (
  colors.length > 1
    ? <View style={{ width: size, height: size, borderRadius: radius, overflow: 'hidden' }}><Gradient from={colors[0]} to={colors[1]} /></View>
    : <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: colors[0] }} />
);

const OVERLAY_ROWS: { key: keyof LayerVisibility; name: string; colors: string[] }[] = [
  { key: 'redlineBlueline', name: 'Redline Blueline', colors: ['#ef4444', '#3b82f6'] },
  { key: 'congestedArea', name: 'Congested Area', colors: ['#f97316'] },
  { key: 'hillStation', name: 'Hill Station', colors: ['#22c55e'] },
  { key: 'todZones', name: 'TOD Zones', colors: ['#f43f5e'] },
  { key: 'riverMh', name: 'River MH', colors: ['#42A5F5'] },
  { key: 'waterbody', name: 'Water Body', colors: ['#00897B'] },
];

/** Redline Blueline shows two separate squares, the rest one */
function OverlaySwatch({ colors, size }: { colors: string[]; size: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: size > 10 ? 4 : 2 }}>
      {colors.map((c) => <View key={c} style={{ width: size, height: size, borderRadius: 2, backgroundColor: c }} />)}
    </View>
  );
}

// ── Development Plans (DP Layers tab) ────────────────────────────────────────
export function ClassicDpSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { isLoggedIn, user } = useAuth();
  const m = useMapState();
  const pro = isPro(user);
  const [groupOpen, setGroupOpen] = useState(true);
  const allOn = OVERLAY_ROWS.every((o) => m.visibility[o.key]);

  const row = (label: string, value: boolean, onChange: (v: boolean) => void, swatch?: ReactNode, bold?: boolean) => (
    <View style={s.layerRow}>
      <CheckBox value={value} onChange={onChange} />
      {swatch}
      <Text style={[s.layerText, bold && { fontFamily: fonts.semibold }]}>{label}</Text>
    </View>
  );

  return (
    <ClassicSheet visible={visible} title="Development Plans" onClose={onClose}>
      <View style={{ padding: 20, gap: 8 }}>
        {row('DP Layers', m.dpVisible, m.setDpVisible, undefined, true)}
        {row('Regional Plan', m.visibility.rp, (v) => m.setLayer('rp', v), <Swatch colors={['#4ade80', '#60a5fa']} />)}
        {row('Contour Lines', m.visibility.contour, (v) => m.setLayer('contour', v), <Swatch colors={['#c17a3a']} />)}
        {row('Admin Boundaries', m.visibility.allFeatures, (v) => m.setLayer('allFeatures', v), <Swatch colors={['#ff6600']} />)}

        {/* Overlay group — faded and covered by the upgrade card for non-Pro users (web: blur-sm) */}
        <View style={s.group}>
          <View style={!pro && s.lockedBehind} pointerEvents={pro ? 'auto' : 'none'}>
            <Pressable onPress={() => setGroupOpen(!groupOpen)} style={s.groupHead}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <CheckBox value={allOn} onChange={(v) => OVERLAY_ROWS.forEach((o) => m.setLayer(o.key, v))} />
                <Text style={[s.layerText, { fontFamily: fonts.semibold }]}>Overlay</Text>
              </View>
              <ChevronDown size={16} color="#9ca3af" style={{ transform: [{ rotate: groupOpen ? '180deg' : '0deg' }] }} />
            </Pressable>
            {groupOpen && OVERLAY_ROWS.map((o) => (
              <View key={o.key} style={s.subRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <OverlaySwatch colors={o.colors} size={12} />
                  <Text style={s.layerText}>{o.name}</Text>
                </View>
                <MiniSwitch value={m.visibility[o.key]} onChange={(v) => m.setLayer(o.key, v)} />
              </View>
            ))}
          </View>

          {!pro && (
            <View style={s.lockCard}>
              <Text style={{ fontSize: 18 }}>🔒</Text>
              <Text style={s.lockText}>Upgrade to <Text style={{ color: '#9333ea', fontFamily: fonts.bold }}>Pro</Text> to unlock Overlay layers</Text>
              <View style={s.lockGrid}>
                {OVERLAY_ROWS.map((o) => (
                  <View key={o.key} style={s.lockCell}>
                    <View style={s.lockSwatch}><OverlaySwatch colors={o.colors} size={10} /></View>
                    <Text style={s.lockItem} numberOfLines={1}>{o.name}</Text>
                  </View>
                ))}
              </View>
              <Pressable style={s.gradBtn} onPress={() => {
                if (!isLoggedIn) { onClose(); events.openLogin.emit(); return; }
                events.openPayment.emit();
              }}>
                <Gradient />
                <Text style={s.gradBtnText}>{isLoggedIn ? 'Upgrade to Pro 👑' : 'Login to Continue'}</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </ClassicSheet>
  );
}

// ── My Properties (plotmitrafront UserProfile.jsx) — shown on the Account page ──────
type Property = {
  id: number; gid: string; district: string; taluka: string; village: string; created_at: string;
  email?: string; remark?: string; file_7_12?: string | null; file_mojni?: string | null; file_architecture?: string | null;
};

const formatDate = (d: string) => {
  try { return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); } catch { return d; }
};

export function MyPropertiesSection({ visible }: { visible: boolean }) {
  const [items, setItems] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [expanded, setExpanded] = useState<number | null>(null);

  const load = async (n: number) => {
    setLoading(true); setError(null);
    try {
      const res = await api<{ data: { properties: Property[]; total_pages: number; total: number } }>(
        `${API_ROOT}/property-documents/my-properties?page=${n}&limit=5`);
      setItems(res.data?.properties || []);
      setPages(res.data?.total_pages || 1);
      setTotal(res.data?.total || 0);
    } catch {
      setError('Could not load uploads.');
    } finally {
      setLoading(false);
    }
  };

  // Page 1 every time the page opens (web: fetchFiles(1) when the profile opens)
  useEffect(() => {
    if (!visible) return;
    setPage(1);
    load(1);
  }, [visible]);

  const go = (n: number) => { setPage(n); load(n); };

  return (
    <View>
      <View style={[s.labelRow, { justifyContent: 'space-between', marginBottom: 8 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
            <Path stroke="#c084fc" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </Svg>
          <Text style={s.label}>My Properties</Text>
        </View>
        {total > 0 && <Text style={s.totalBadge}>{total} total</Text>}
      </View>

      {loading ? (
        <View style={{ gap: 8 }}>{[1, 2, 3].map((i) => <View key={i} style={s.skeleton} />)}</View>
      ) : error ? (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 16 }}>
          <Svg width={32} height={32} viewBox="0 0 24 24" fill="none">
            <Path stroke="#fca5a5" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </Svg>
          <Text style={s.muted}>{error}</Text>
          <Pressable onPress={() => load(page)}><Text style={s.retry}>Try again</Text></Pressable>
        </View>
      ) : items.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 24 }}>
          <Svg width={40} height={40} viewBox="0 0 24 24" fill="none">
            <Path stroke="#e5e7eb" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"
              d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </Svg>
          <Text style={s.muted}>No properties submitted yet</Text>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          {items.map((p) => {
            const open = expanded === p.id;
            return (
              <View key={p.id} style={s.prop}>
                <Pressable onPress={() => setExpanded(open ? null : p.id)} style={({ pressed }) => [s.propHead, pressed && { backgroundColor: '#faf5ff' }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={s.propId}>{p.gid}</Text>
                    <Text style={s.small}>{p.district} · {p.taluka} · {p.village}</Text>
                  </View>
                  <Text style={s.small}>{formatDate(p.created_at)}</Text>
                  <ChevronDown size={14} color="#9ca3af" style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
                </Pressable>
                {open && (
                  <View style={s.propBody}>
                    <Text style={s.small}>📧 <Text style={s.propValue}>{p.email}</Text></Text>
                    {!!p.remark && <Text style={s.small}>📝 <Text style={s.propValue}>{p.remark}</Text></Text>}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 4 }}>
                      {([['file_7_12', '7/12'], ['file_mojni', 'Mojni'], ['file_architecture', 'Architecture']] as const).map(([k, l]) => (
                        <Text key={k} style={[s.fileBadge, p[k] ? s.fileYes : s.fileNo]}>{p[k] ? '✓' : '—'} {l}</Text>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            );
          })}
          {pages > 1 && (
            <View style={s.pager}>
              <Pressable disabled={page === 1} onPress={() => go(page - 1)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, opacity: page === 1 ? 0.3 : 1 }}>
                <ChevronLeft size={14} color="#6b7280" /><Text style={s.pageBtn}>Prev</Text>
              </Pressable>
              <Text style={s.small}>{page} / {pages}</Text>
              <Pressable disabled={page === pages} onPress={() => go(page + 1)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, opacity: page === pages ? 0.3 : 1 }}>
                <Text style={s.pageBtn}>Next</Text><ChevronRight size={14} color="#6b7280" />
              </Pressable>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

// ── My Bookmarks (bookmark button) ───────────────────────────────────────────
export function ClassicBookmarksSheet({ visible, onClose, onSelect }: { visible: boolean; onClose: () => void; onSelect: (b: Bookmark) => void }) {
  const { isLoggedIn } = useAuth();
  const [list, setList] = useState<Bookmark[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [name, setName] = useState('');

  // Fresh from the server every time the sheet opens
  useEffect(() => {
    if (!visible) return;
    if (!isLoggedIn) { setLoading(false); return; }
    let alive = true;
    setLoading(true);
    fetchBookmarks().then((l) => { if (alive) { setList([...l]); setLoading(false); } });
    return () => { alive = false; };
  }, [visible, isLoggedIn]);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? list.filter((b) => [b.label, b.village, b.village_en, b.gut, b.taluka, b.district].filter(Boolean).some((v) => String(v).toLowerCase().includes(q)))
    : list;

  const confirmRename = async (id: number) => {
    setList([...(await renameBookmark(id, name))]);
    setEditing(null); setName('');
  };

  let body: ReactNode;
  if (!isLoggedIn) {
    body = <LoginGate text="Please login to save and view your bookmarks"
      items={['Save parcels for quick access', 'Fly back to saved locations', 'Access bookmarks anytime']}
      onLogin={() => { onClose(); events.openLogin.emit(); }} />;
  } else if (loading) {
    body = (
      <View style={{ alignItems: 'center', gap: 12, paddingVertical: 48 }}>
        <ActivityIndicator size="large" color="#a855f7" />
        <Text style={s.muted}>Loading bookmarks...</Text>
      </View>
    );
  } else if (list.length === 0) {
    body = (
      <View style={{ alignItems: 'center', gap: 12, paddingVertical: 40, paddingHorizontal: 16 }}>
        <View style={s.emptyIcon}>
          <Svg width={28} height={28} viewBox="0 0 24 24" fill="none">
            <Path stroke="#d8b4fe" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
          </Svg>
        </View>
        <View style={{ alignItems: 'center' }}>
          <Text style={s.emptyTitle}>No bookmarks yet</Text>
          <Text style={[s.muted, { marginTop: 4, textAlign: 'center' }]}>Click a parcel and tap &quot;Save Plot&quot; to add one</Text>
        </View>
      </View>
    );
  } else {
    body = (
      <View style={{ padding: 8 }}>
        <View style={{ paddingHorizontal: 4, paddingBottom: 8 }}>
          <Text style={s.count}>{list.length} {list.length === 1 ? 'bookmark' : 'bookmarks'}</Text>
          <View style={s.searchBox}>
            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
              <Path stroke="#9ca3af" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" />
            </Svg>
            <TextInput value={query} onChangeText={setQuery} placeholder="Search bookmarks..." placeholderTextColor="#9ca3af"
              style={s.searchInput} autoCorrect={false} />
          </View>
        </View>
        <View style={{ gap: 8 }}>
          {filtered.length === 0 ? (
            <Text style={[s.muted, { textAlign: 'center', paddingVertical: 24 }]}>No bookmarks match &quot;{query}&quot;</Text>
          ) : filtered.map((b) => (
            <Pressable key={b.id} onPress={() => { if (editing !== b.id) { onSelect(b); onClose(); } }}
              style={({ pressed }) => [s.bm, pressed && { borderColor: '#d8b4fe', backgroundColor: '#fcfaff' }]}>
              <View style={s.bmIcon}>
                <Svg width={16} height={16} viewBox="0 0 24 24"><Path fill="#a855f7" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" /></Svg>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                {editing === b.id ? (
                  <TextInput value={name} onChangeText={setName} autoFocus onSubmitEditing={() => confirmRename(b.id)} style={s.renameInput} />
                ) : (
                  <>
                    <Text style={s.bmLabel} numberOfLines={1}>{b.label}</Text>
                    {!!(b.taluka || b.district) && <Text style={s.small} numberOfLines={1}>{[b.taluka, b.district].filter(Boolean).join(', ')}</Text>}
                  </>
                )}
              </View>
              {editing === b.id ? (
                <Pressable onPress={() => confirmRename(b.id)} hitSlop={6} style={s.iconBtn}><Check size={16} color="#22c55e" strokeWidth={2.5} /></Pressable>
              ) : (
                <Pressable onPress={() => { setEditing(b.id); setName(b.label); }} hitSlop={6} style={[s.iconBtn, { opacity: 0.6 }]}>
                  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                    <Path stroke="#9ca3af" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </Svg>
                </Pressable>
              )}
              <Pressable onPress={async () => setList([...(await removeBookmark(b.id))])} hitSlop={6} style={[s.iconBtn, { opacity: 0.6 }]}>
                <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                  <Path stroke="#f87171" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </Svg>
              </Pressable>
            </Pressable>
          ))}
        </View>
      </View>
    );
  }

  return <ClassicSheet visible={visible} title="My Bookmarks" onClose={onClose}>{body}</ClassicSheet>;
}

const s = StyleSheet.create({
  handleWrap: { alignItems: 'center', paddingTop: 12, paddingBottom: 4 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#d1d5db' },
  // web: border-b falls back to the text colour (Tailwind v4)
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 8,
    backgroundColor: '#faf5ff', borderBottomWidth: 1, borderBottomColor: '#111827',
  },
  title: { fontSize: 18, fontFamily: fonts.bold, color: '#111827' },
  close: { padding: 8, borderRadius: 999 },

  checkbox: { width: 16, height: 16, borderRadius: 3, borderWidth: 1.5, borderColor: '#9ca3af', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  layerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', backgroundColor: '#fff' },
  layerText: { fontSize: 14, fontFamily: fonts.semibold, color: '#374151' },
  group: { marginTop: 4, borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 12, overflow: 'hidden' },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, backgroundColor: '#f9fafb' },
  subRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  miniTrack: { width: 32, height: 16, borderRadius: 8 },
  miniKnob: { position: 'absolute', top: 2, width: 12, height: 12, borderRadius: 6, backgroundColor: '#fff', ...shadow(1) },
  // Faded overlay rows sit behind the lock card; the card (in normal flow) sets the group's height.
  lockedBehind: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden', opacity: 0.2 },
  lockCard: {
    alignItems: 'center', gap: 6, paddingVertical: 14, paddingHorizontal: 12,
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
  lockText: { fontSize: 12, lineHeight: 18, fontFamily: fonts.semibold, color: '#1f2937', textAlign: 'center' },
  lockGrid: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'stretch', rowGap: 6, paddingHorizontal: 8, marginTop: 2 },
  lockCell: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 6 },
  lockSwatch: { width: 24, alignItems: 'flex-start' },
  lockItem: { flexShrink: 1, fontSize: 11, color: '#6b7280', fontFamily: fonts.regular },
  gradBtn: { overflow: 'hidden', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 6, marginTop: 4 },
  gradBtnText: { fontSize: 12, fontFamily: fonts.bold, color: '#fff' },

  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  label: { fontSize: 10, fontFamily: fonts.bold, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 2 },
  totalBadge: { fontSize: 10, fontFamily: fonts.bold, color: '#a21caf', backgroundColor: '#faf5ff', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  skeleton: { height: 56, borderRadius: 12, backgroundColor: '#f3f4f6' },
  muted: { fontSize: 12, color: '#9ca3af', fontFamily: fonts.regular },
  retry: { fontSize: 12, fontFamily: fonts.bold, color: '#a855f7' },
  prop: { borderRadius: 12, borderWidth: 1, borderColor: '#f3f4f6', overflow: 'hidden' },
  propHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: '#f9fafb' },
  propId: { fontSize: 12, fontFamily: fonts.bold, color: '#a21caf' },
  small: { fontSize: 10, color: '#9ca3af', fontFamily: fonts.regular },
  propBody: { paddingHorizontal: 12, paddingVertical: 12, gap: 4, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  propValue: { color: '#4b5563', fontFamily: fonts.semibold },
  fileBadge: { fontSize: 10, fontFamily: fonts.bold, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  fileYes: { backgroundColor: '#f0fdf4', color: '#16a34a' },
  fileNo: { backgroundColor: '#f3f4f6', color: '#9ca3af' },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 },
  pageBtn: { fontSize: 12, fontFamily: fonts.semibold, color: '#6b7280' },

  count: { fontSize: 12, fontFamily: fonts.bold, color: '#6b7280', marginBottom: 8 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: '#e5e7eb', backgroundColor: '#fff' },
  searchInput: { flex: 1, height: 38, fontSize: 14, color: '#111827', fontFamily: fonts.regular, paddingVertical: 0 },
  emptyIcon: { width: 56, height: 56, borderRadius: 16, backgroundColor: '#faf5ff', alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 14, fontFamily: fonts.semibold, color: '#334155' },
  bm: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#f3f4f6', backgroundColor: '#fff' },
  bmIcon: { width: 32, height: 32, borderRadius: 8, backgroundColor: '#faf5ff', alignItems: 'center', justifyContent: 'center' },
  bmLabel: { fontSize: 14, fontFamily: fonts.semibold, color: '#1f2937' },
  renameInput: { height: 32, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderColor: '#d8b4fe', fontSize: 14, color: '#111827', fontFamily: fonts.regular, paddingVertical: 0 },
  iconBtn: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});

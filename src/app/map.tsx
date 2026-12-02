import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { BlurTargetView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthContext';
import { events } from '@/lib/events';
import { fonts } from '@/lib/fonts';
import { saveUserLocation } from '@/lib/userLocation';
import { takeRestoredSheets, updateSession } from '@/lib/session';
import type { Bookmark } from '@/lib/bookmarks';
import { PlotMap } from '@/map/PlotMap';
import { useMapState, type Tool } from '@/map/MapContext';
import { PlacesSearch } from '@/features/search/PlacesSearch';
import { MapControls } from '@/features/map/MapControls';
import { NavBar, NAV_H, type NavTab } from '@/features/map/NavBar';
import { MeasureTool } from '@/features/tools/MeasureTool';
import { SlopeTool } from '@/features/tools/SlopeTool';
import { SatelliteTool } from '@/features/tools/SatelliteTool';
import { CompareSlider } from '@/features/tools/CompareSlider';
import { Legend } from '@/features/tools/Legend';
import { DownloadPanel } from '@/features/download/DownloadPanel';
import { LandInsightsSheet } from '@/features/insights/LandInsightsSheet';
import { ClassicBookmarksSheet, ClassicDpSheet } from '@/features/classic/ClassicSheets';
import { AccountPage } from '@/features/account/AccountPage';
import { ChatSheet } from '@/features/chat/ChatSheet';
import { PaymentModal } from '@/features/payment/PaymentModal';
import { FeedbackModal, FeedbackPrompt } from '@/features/feedback/Feedback';
import { MapGuide } from '@/features/guide/MapGuide';
import { ReportStatusCard } from '@/features/plot/ReportStatusCard';
import { TermsConsentCard } from '@/features/consent/TermsConsentCard';
import { acceptConsent, flushConsent, getConsent } from '@/lib/consentApi';

// Height of the "Gut …, Village · Get report" popup above the plot dot (card + tip + 12dp offset)
const POPUP_ABOVE_DOT = 70;

export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const { isLoggedIn, showWelcome, user } = useAuth();
  const m = useMapState();
  const navH = NAV_H + insets.bottom;

  // "Zoom in to explore" guide only for logged-out users; logged in → straight to the map
  const [guide, setGuide] = useState(() => !isLoggedIn);
  const blurTarget = useRef<ComponentRef<typeof View> | null>(null);
  // Sheets that were open when the user left (< 30 min ago, logged in) come back; see lib/session
  const [initialSheets] = useState(() => (isLoggedIn ? takeRestoredSheets() : null));
  const [dpSheet, setDpSheet] = useState(!!initialSheets?.dpSheet);
  const [account, setAccount] = useState(!!initialSheets?.account);
  const [saved, setSaved] = useState(!!initialSheets?.saved);
  const [chat, setChat] = useState(false);
  const [pdf, setPdf] = useState(!!initialSheets?.pdf);
  const [legend, setLegend] = useState(!!initialSheets?.legend);
  const [payment, setPayment] = useState(false);
  const [showUser, setShowUser] = useState(false);

  // Logged out / session ended → back to the welcome screen (as the web app does)
  useEffect(() => {
    if (!showWelcome) return;
    setAccount(false); setSaved(false); setPdf(false); setChat(false); setDpSheet(false);
    m.setSelectedParcel(null); m.setTool('none');
    router.replace('/welcome');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showWelcome]);

  // Remember which sheets are open, so they come back if Android kills the app in the background
  useEffect(() => {
    if (isLoggedIn) updateSession({ sheets: { pdf, dpSheet, account, saved, legend } });
  }, [isLoggedIn, pdf, dpSheet, account, saved, legend]);

  // ── Global requests from any panel ───────────────────────────────────────
  const openLogin = useCallback(() => router.push('/login'), []);
  useEffect(() => events.openLogin.on(openLogin), [openLogin]);
  useEffect(() => events.openPayment.on(() => (isLoggedIn ? setPayment(true) : openLogin())), [isLoggedIn, openLogin]);

  // Pro users start with the restriction overlays switched on (plotmitrafront dp.jsx, after /auth/me)
  const isProUser = user?.plan_name === 'Pro';
  useEffect(() => {
    if (!isProUser) return;
    (['redlineBlueline', 'congestedArea', 'hillStation', 'todZones', 'riverMh', 'waterbody'] as const).forEach((k) => m.setLayer(k, true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isProUser]);

  // Save the user's location once per app open / login (web: LocationPrompt.jsx).
  // Waits for the map guide to close, so the permission dialog doesn't pop up over it.
  const locationSaved = useRef(false);
  useEffect(() => {
    if (!isLoggedIn) { locationSaved.current = false; return; }
    if (guide || locationSaved.current) return;
    locationSaved.current = true;
    saveUserLocation();
  }, [isLoggedIn, guide]);

  // Zooming into plot level while logged out asks for login (once per crossing)
  const askedAtZoom = useRef(false);
  useEffect(() => {
    if (!m.atPlotZoom) { askedAtZoom.current = false; return; }
    if (isLoggedIn || guide || askedAtZoom.current) return;
    askedAtZoom.current = true;
    const t = setTimeout(openLogin, 500);
    return () => clearTimeout(t);
  }, [m.atPlotZoom, isLoggedIn, guide, openLogin]);

  /** closeAllPanels() in dp.jsx */
  const closeAll = useCallback(() => {
    m.setSelectedParcel(null);
    m.setTool('none');
    setLegend(false);
  }, [m]);

  // A tapped plot opens the Land Insights sheet straight away, as in the Play Store app
  // (plotmitrafront version1 MobileInterface.jsx). Chat open → it keeps following the plot instead.
  useEffect(() => {
    if (m.selectedParcel) {
      if (chat) return;
      setDpSheet(false); setLegend(false);
      setPdf(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.selectedParcel]);

  // A plot tapped low on the screen would sit under the Land Insights sheet: once the sheet has its
  // height, the map slides so the dot and its "Get report" popup sit in the clear area above it.
  // Only right after the tap (the sheet grows as its data loads), so it never fights the user's own panning.
  const [insightsH, setInsightsH] = useState(0);
  const [screenH, setScreenH] = useState(0);
  const pickedAt = useRef(0);
  useEffect(() => { pickedAt.current = Date.now(); }, [m.selectedParcel]);
  useEffect(() => {
    const p = m.selectedParcel;
    if (!pdf || !p || !insightsH || !screenH || Date.now() - pickedAt.current > 3000) return;
    let stale = false;
    (async () => {
      const pt = await m.project([p.coordinates.lng, p.coordinates.lat]);
      if (!pt || stale) return;
      const top = insets.top + 12 + 56 + POPUP_ABOVE_DOT; // popup must clear the search bar
      const bottom = screenH - insightsH - 16;
      if (bottom <= top || (pt[1] >= top && pt[1] <= bottom)) return;
      const target = (top + bottom) / 2;
      const center = await m.mapRef.current?.unproject([pt[0], pt[1] - target + screenH / 2]).catch(() => null);
      if (!center || stale) return;
      m.cameraRef.current?.easeTo({ center: [center[0], center[1]], duration: 450 });
    })();
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.selectedParcel, pdf, insightsH, screenH]);

  // "Get report" on the plot popup: the download runs, Land Insights closes (the plot stays selected)
  const onReport = useCallback(() => setPdf(false), []);

  // Sheets over the map stop plot taps (the Land Insights sheet allows them once a plot is selected)
  // (Tools that take taps — measure, slope, draw, download-from-map — claim them via claimPress first.)
  useEffect(() => {
    m.blockParcelTap.current = dpSheet || account || (pdf && !m.selectedParcel) || m.tool === 'download';
  }, [dpSheet, account, pdf, m.selectedParcel, m.tool, m.blockParcelTap]);

  const downloadOpen = m.tool === 'download';

  // Any sheet opening closes the keyboard, so it never sits under or beside a sheet
  useEffect(() => {
    if (pdf || dpSheet || account || saved || legend || downloadOpen) Keyboard.dismiss();
  }, [pdf, dpSheet, account, saved, legend, downloadOpen]);

  const toggleTool = (t: Tool) => {
    if (m.tool === t) { m.setTool('none'); return; }
    setPdf(false); setDpSheet(false);
    m.setSelectedParcel(null);
    setLegend(false);
    m.setTool(t);
  };

  const onTab = (tab: NavTab) => {
    if (tab === 'rasters') {
      if (downloadOpen) return;
      setPdf(false); closeAll();
      setDpSheet((v) => !v);
    } else if (tab === 'download') {
      setPdf(false); setDpSheet(false);
      toggleTool('download');
    } else if (tab === 'slope') {
      // Same as the old Elevation profile map button
      toggleTool('slope');
    } else if (tab === 'pdf') {
      if (downloadOpen) return;
      setDpSheet(false); closeAll();
      setPdf(true);
    }
  };

  // Same as the old Satellite nav tab (the button now sits with the map buttons)
  const openSatellite = () => {
    if (downloadOpen) return;
    setPdf(false); setDpSheet(false);
    toggleTool('satellite');
  };

  const onPremium = () => {
    if (downloadOpen) return;
    if (!isLoggedIn) { openLogin(); return; }
    setAccount(false);
    setPayment(true);
  };

  const openChat = () => {
    setDpSheet(false); setPdf(false); setSaved(false);
    closeAll();
    setChat(true);
  };

  const toggleAccount = () => {
    if (!isLoggedIn) { openLogin(); return; }
    if (account) { setAccount(false); return; }
    setPdf(false); setSaved(false); setChat(false); setDpSheet(false);
    closeAll();
    setAccount(true);
  };

  /** Bookmark button on the map (web version1: My Bookmarks sheet) → Saved plots page */
  const openBookmarks = () => {
    setPdf(false); setChat(false); setDpSheet(false); setAccount(false);
    closeAll();
    setSaved(true);
  };

  const selectBookmark = (b: Bookmark) => {
    if (b.lng == null || b.lat == null) return;
    m.flyTo([b.lng, b.lat], b.zoom || 16, 1500);
    m.setSelectedParcel({
      gut: b.gut, village: b.village, taluka: b.taluka, district: b.district,
      villageEn: b.village_en || b.village, talukaEn: b.taluka_en || b.taluka, districtEn: b.district_en || b.district,
      coordinates: { lng: b.lng, lat: b.lat },
    });
    setSaved(false); setAccount(false);
  };

  const activeTab: NavTab | null = pdf ? 'pdf' : dpSheet ? 'rasters' : downloadOpen ? 'download' : m.tool === 'slope' ? 'slope' : null;
  // plotmitrafront layout: search bar top-3 left-3 right-14 inside the safe area
  const searchTop = insets.top + 12;

  // Terms acceptance (server: /users/consent). Logged-in users who never accepted get a card that
  // only Continue closes; new logins already accepted on the login screen.
  const [consent, setConsent] = useState({ open: false, marketing: false });
  const userMobile = isLoggedIn ? user?.mobile : undefined;
  useEffect(() => {
    if (!userMobile) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      // An acceptance from login / an earlier Continue that couldn't be sent goes now;
      // while it still can't be sent, don't ask again
      if (!(await flushConsent(userMobile))) return;
      try {
        const c = await getConsent();
        if (!alive || c.accepted) return;
        // A moment after the map is ready (behind the splash if that is still up)
        timer = setTimeout(() => { if (alive) setConsent({ open: true, marketing: !!c.marketing_opt_in }); }, 1000);
      } catch {
        // Server unreachable: ask on the next app open rather than block someone offline
      }
    })();
    return () => { alive = false; clearTimeout(timer); };
  }, [userMobile]);

  const acceptTerms = async (marketing: boolean) => {
    // Sent now, or kept on the phone and sent on the next app open; the card closes either way
    if (userMobile) await acceptConsent(userMobile, marketing);
    setConsent((c) => ({ ...c, open: false }));
  };

  return (
    <View style={s.root} onLayout={(e) => setScreenH(e.nativeEvent.layout.height)}>
      {/* Everything the map guide blurs behind its card (Android blurs only inside a BlurTargetView) */}
      <BlurTargetView ref={blurTarget} style={StyleSheet.absoluteFill}>
      {/* Plain View inside: BlurTargetView clips its children to their own boxes on Android, which cut
          off anything drawn outside them (the Premium button rising above the nav bar). A normal
          React Native View lets them draw outside, as before the blur was added. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <PlotMap showUserLocation={showUser} onReport={onReport} />
      {/* The web app's page starts below the status bar, which sits on a white strip */}
      <View pointerEvents="none" style={[s.statusStrip, { height: insets.top }]} />
      <CompareSlider top={searchTop + 56} bottom={navH} />

      <View style={[s.search, { top: searchTop }]}>
        <PlacesSearch onMenu={toggleAccount} onSelect={(p) => { setDpSheet(false); m.goToPlace(p); }}
          // ✕ in the search bar also removes the searched place's card (not the Download panel's purple pin)
          onClear={() => { if (m.searchMarker && !m.searchMarker.pin) m.setSearchMarker(null); }} />
      </View>

      <MapControls top={insets.top} bottom={insets.bottom} onChat={openChat} onToolToggle={toggleTool} onSatellite={openSatellite}
        onLocated={() => setShowUser(true)} onBookmarks={openBookmarks} />

      {!guide && (
        <Pressable onPress={() => { if (!downloadOpen) { const next = !legend; closeAll(); setLegend(next); } }}
          style={({ pressed }) => [s.legendBtn, { bottom: insets.bottom + 64 }, pressed && { transform: [{ scale: 0.95 }] }]}>
          <Text style={s.legendText}>Legend</Text>
        </Pressable>
      )}

      <Legend visible={legend} onClose={() => setLegend(false)} bottom={insets.bottom + 99} />
      <SatelliteTool />
      <MeasureTool />
      <SlopeTool />
      <DownloadPanel />

      <LandInsightsSheet visible={pdf} onClose={() => { setPdf(false); m.setSelectedParcel(null); }} onHeight={setInsightsH} />

      {!guide && <NavBar active={activeTab} onTab={onTab} onPremium={onPremium} bottomInset={insets.bottom} />}

      <ClassicDpSheet visible={dpSheet} onClose={() => setDpSheet(false)} />
      <ChatSheet visible={chat} parcel={m.selectedParcel} onClose={() => { setChat(false); m.setSelectedParcel(null); }} />
      {/* ☰ → Account page (with My Properties); Saved plots / bookmark button → "My Bookmarks" sheet */}
      <AccountPage visible={account} savedOpen={saved} onClose={() => setAccount(false)} onOpenSaved={() => setSaved(true)} />
      <ClassicBookmarksSheet visible={saved} onClose={() => setSaved(false)} onSelect={selectBookmark} />
      </View>
      </BlurTargetView>

      {/* "Get report" progress / saved / failed, just above the nav bar */}
      <ReportStatusCard bottom={navH + 10} />
      <FeedbackPrompt />
      <MapGuide visible={guide} onClose={() => setGuide(false)} blurTarget={blurTarget} />
      <PaymentModal visible={payment} onClose={() => setPayment(false)} />
      <FeedbackModal />
      {/* Topmost: one-time Terms acceptance for already-logged-in users */}
      <TermsConsentCard visible={consent.open} initialMarketing={consent.marketing} onAccept={acceptTerms} />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#eef5fd' },
  statusStrip: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: '#fff', zIndex: 46, elevation: 1 },
  search: { position: 'absolute', left: 12, right: 56, zIndex: 45 },
  legendBtn: {
    position: 'absolute', left: 8, zIndex: 40, backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', elevation: 6,
    shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 4 },
  },
  legendText: { fontSize: 12, fontFamily: fonts.semibold, color: '#374151' },
});

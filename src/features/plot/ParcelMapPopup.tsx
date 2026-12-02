import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Marker } from '@maplibre/maplibre-react-native';
import { ArrowRight } from 'lucide-react-native';
import { fonts } from '@/lib/fonts';
import { parcelKey, type Parcel } from '@/lib/types';
import { reportJob, useReportJob } from './reportJob';

/**
 * Small "Gut 260, Village · Get report" card shown above the tapped-plot dot
 * (web: KMLComponents/ParcelMapPopup.jsx), as a map Marker.
 *
 * On Android a tap on a Marker never reaches the views inside it: the native map catches the tap,
 * finds the marker and fires only the Marker's onPress. So the whole card is the button, through
 * that onPress. The report itself runs in reportJob; its progress, result and errors
 * (Retry / Upgrade) show in ReportStatusCard above the nav bar.
 */
// A tap on the popup can also reach the map underneath (seen on device: the plot under the card got
// selected and Land Insights reopened). PlotMap ignores map taps that come with a popup press.
let lastPopupPress = 0;
const SAME_TAP_MS = 500;
export const popupPressedRecently = () => Date.now() - lastPopupPress < SAME_TAP_MS;
/** Call from the onPress of any card on the map (this popup, the searched-place card) */
export const markPopupPress = () => { lastPopupPress = Date.now(); };

export function ParcelPopupMarker({ parcel, isLoggedIn, onReport }: {
  parcel: Parcel; isLoggedIn: boolean; onReport?: () => void;
}) {
  const job = useReportJob();
  const key = parcelKey(parcel);
  const loading = job.status === 'running' && job.key === key;
  const place = parcel.villageEn || parcel.village;
  const label = `Gut ${parcel.gut}${place ? `, ${place}` : ''}`;

  const onPress = () => {
    markPopupPress();
    // One report at a time; the card shows the one in progress
    if (!isLoggedIn || job.status === 'running') return;
    reportJob.start({ key, label, gut: parcel.gut, village: parcel.village, taluka: parcel.taluka, district: parcel.district });
    // The map screen closes Land Insights so the popup and the status card stay in view
    onReport?.();
  };

  return (
    <Marker id="parcel-popup" anchor="bottom" offset={[0, -12]} onPress={onPress}
      lngLat={[parcel.coordinates.lng, parcel.coordinates.lat]}>
      <View style={s.wrap}>
        <View style={s.card}>
          <View style={s.row}>
            <Text style={s.title} numberOfLines={1}>{label}</Text>
            {isLoggedIn && (
              <View style={[s.btn, loading && { opacity: 0.8 }]}>
                <Text style={s.btnText}>{loading ? 'Generating...' : 'Get report'}</Text>
                {loading
                  ? <ActivityIndicator size={12} color="#fff" />
                  : <ArrowRight size={14} color="#fff" strokeWidth={2.4} />}
              </View>
            )}
          </View>
        </View>
        <View style={s.tip} />
      </View>
    </Marker>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: 'center' },
  card: {
    backgroundColor: '#fff', borderRadius: 10, paddingVertical: 5, paddingLeft: 12, paddingRight: 5,
    maxWidth: 300, elevation: 6,
    shadowColor: '#141828', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 6 },
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 },
  title: { flexShrink: 1, fontSize: 13, fontFamily: fonts.bold, color: '#1f2330' },
  btn: {
    height: 32, paddingHorizontal: 10, borderRadius: 7, backgroundColor: '#7c3aed',
    flexDirection: 'row', alignItems: 'center', gap: 4,
  },
  btnText: { fontSize: 12, fontFamily: fonts.bold, color: '#fff' },
  // Downward pointer under the card (the web popup's tip)
  tip: {
    width: 0, height: 0, marginTop: -1,
    borderLeftWidth: 7, borderRightWidth: 7, borderTopWidth: 8,
    borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#fff',
  },
});

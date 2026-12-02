import { memo, useEffect, useMemo, useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  Marker,
  NativeUserLocation,
  RasterSource,
  TransformRequestManager,
  VectorSource,
} from '@maplibre/maplibre-react-native';
import { getCurrentAccessToken, onAccessTokenChange } from '@/lib/storage';
import { getRestoredSession, updateSession } from '@/lib/session';
import { useAuth } from '@/auth/AuthContext';
import {
  AUTH_SOURCES,
  BASE_STYLE,
  BASEMAPS,
  CONTOUR_SOURCE,
  DP_WMS_URL,
  TILE_HOST,
  waybackTiles,
  type LayerVisibility,
  type VectorSourceDef,
} from './layers';
import { useMapState, type ToolOverlay } from './MapContext';
import { parcelKey } from '@/lib/types';
import { events } from '@/lib/events';
import { X } from 'lucide-react-native';
import { ParcelPopupMarker, markPopupPress, popupPressedRecently } from '@/features/plot/ParcelMapPopup';
import { shadow } from '@/components/ui';

const AUTH_HEADER_ID = 'pm-tiles-auth';

/** Keeps the Authorization header on tiles.geopulsea.com requests in sync with the session */
function useTileAuth() {
  const [token, setToken] = useState<string | null>(getCurrentAccessToken());
  // True once the header is registered; tile sources mount only after that, so their very
  // first requests already carry the token (a tile that got 401 is not requested again)
  const [headerReady, setHeaderReady] = useState(false);
  useEffect(() => onAccessTokenChange(setToken), []);
  useEffect(() => {
    if (token) {
      // Same id → updated in place on refresh, so the sources need no remount
      TransformRequestManager.addHeader({
        id: AUTH_HEADER_ID,
        match: 'tiles\\.geopulsea\\.com',
        name: 'Authorization',
        value: `Bearer ${token}`,
      });
      setHeaderReady(true);
    } else {
      try { TransformRequestManager.removeHeader(AUTH_HEADER_ID); } catch { /* not set */ }
      setHeaderReady(false);
    }
  }, [token]);
  return { token, headerReady };
}

type VisCtx = { visibility: LayerVisibility; dp: boolean };

const isVisible = (group: string, { visibility, dp }: VisCtx) => {
  if (group === 'always') return true;
  if (group === 'dp') return dp && visibility.plu;
  return visibility[group as keyof LayerVisibility];
};

const SourceLayers = memo(function SourceLayers({
  def, vis, opacity, satellite, keySuffix,
}: { def: VectorSourceDef; vis: VisCtx; opacity: number; satellite: boolean; keySuffix: string }) {
  return (
    <VectorSource
      key={`${def.id}-${keySuffix}`}
      id={def.id}
      {...(def.url ? { url: def.url } : { tiles: [`${TILE_HOST}/${def.path}/{z}/{x}/{y}`] })}
      minzoom={def.minzoom}
      maxzoom={def.maxzoom}
    >
      {def.layers.map(({ group, ...l }) => {
        let paint = l.paint as Record<string, unknown> | undefined;
        // Opacity slider drives the DP / RP fills (same as web)
        if (l.id === 'plu1_fill' || l.id === 'RP_fill') paint = { ...paint, 'fill-opacity': opacity };
        // On historical imagery the boundaries are drawn thicker (SatelliteTool.jsx)
        if (satellite && (l.id === 'all_features_outline' || l.id === 'villagesmh_outline')) {
          paint = { ...paint, 'line-width': 2, 'line-opacity': 1 };
        }
        const layout = { ...(l as { layout?: object }).layout, visibility: isVisible(group, vis) ? 'visible' : 'none' };
        return <Layer key={l.id} {...(l as any)} paint={paint} layout={layout} />;
      })}
    </VectorSource>
  );
});

const EMPTY_FC: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

function overlayToGeoJSON(o: ToolOverlay | null): GeoJSON.FeatureCollection {
  if (!o) return EMPTY_FC;
  const features: GeoJSON.Feature[] = [];
  if (o.polygon && o.polygon.length >= 4) {
    features.push({ type: 'Feature', properties: { kind: 'polygon' }, geometry: { type: 'Polygon', coordinates: [o.polygon] } });
  }
  if (o.line && o.line.length >= 2) {
    features.push({ type: 'Feature', properties: { kind: 'line' }, geometry: { type: 'LineString', coordinates: o.line } });
  }
  o.points.forEach((p) => features.push({ type: 'Feature', properties: { kind: 'point' }, geometry: { type: 'Point', coordinates: p } }));
  o.labels?.forEach((l) => features.push({ type: 'Feature', properties: { kind: 'label', text: l.text }, geometry: { type: 'Point', coordinates: l.coord } }));
  return { type: 'FeatureCollection', features };
}

function OverlayLayers({ id, overlay }: { id: string; overlay: ToolOverlay | null }) {
  const data = useMemo(() => overlayToGeoJSON(overlay), [overlay]);
  const color = overlay?.color ?? '#a855f7';
  return (
    <GeoJSONSource id={`ov-${id}`} data={data}>
      <Layer id={`ov-${id}-fill`} type="fill" filter={['==', ['get', 'kind'], 'polygon']}
        paint={{ 'fill-color': color, 'fill-opacity': 0.18 }} />
      <Layer id={`ov-${id}-line`} type="line" filter={['==', ['get', 'kind'], 'line']}
        paint={{ 'line-color': color, 'line-width': 2.5, ...(overlay?.dashed ? { 'line-dasharray': [2, 1] } : {}) }} />
      <Layer id={`ov-${id}-pt`} type="circle" filter={['==', ['get', 'kind'], 'point']}
        paint={{ 'circle-radius': 6, 'circle-color': color, 'circle-stroke-width': 2, 'circle-stroke-color': '#ffffff' }} />
      <Layer id={`ov-${id}-label`} type="symbol" filter={['==', ['get', 'kind'], 'label']}
        layout={{ 'text-field': ['get', 'text'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-offset': [0, -1.4], 'text-anchor': 'bottom', 'text-allow-overlap': true }}
        paint={{ 'text-color': color, 'text-halo-color': '#ffffff', 'text-halo-width': 2 }} />
    </GeoJSONSource>
  );
}

export const OVERLAY_IDS = ['kml', 'draw', 'measure', 'slope'] as const;

type Props = {
  showUserLocation?: boolean;
  /** "Get report" on the plot popup started a download */
  onReport?: () => void;
};

export function PlotMap({ showUserLocation, onReport }: Props) {
  const { token, headerReady } = useTileAuth();
  const { isLoggedIn } = useAuth();
  const m = useMapState();
  const main = true;
  const satellite = !!m.waybackRelease;
  const vis: VisCtx = { visibility: m.visibility, dp: m.dpVisible };
  // The geopulsea tile sources need the login token (401 without it), so they are not mounted
  // while logged out: no failing requests. The web app shows none of these layers logged out either.
  const authed = isLoggedIn && !!token && headerReady;
  // Contours and tool overlays re-key on login so they are re-added above the tile sources
  const keySuffix = authed ? 'in' : 'out';
  // Opens where the user left it (snapshot exists only for logged-in users), else Pune
  const [initialView] = useState(() => getRestoredSession().camera ?? { center: [73.8567, 18.5204] as [number, number], zoom: 10, bearing: 0 });

  const onPress = async (e: any) => {
    const { lngLat, point } = e.nativeEvent as { lngLat: [number, number]; point: [number, number] };
    // Android keeps the keyboard open on taps outside the text box: close it (and the search list)
    Keyboard.dismiss();
    events.mapTap.emit();
    // Same tap as closing the searched-place card: not a measure / elevation point either
    if (popupPressedRecently()) return;
    if (m.pressHandler.current) { m.pressHandler.current({ lngLat, point }); return; }
    if (m.blockParcelTap.current) return;
    // Same tap as a "Get report" press: no plot lookup. Checked again after the lookup,
    // in case the popup's press event arrives after the map's.
    if (popupPressedRecently()) return;
    const parcel = await m.parcelAt(point, lngLat);
    if (popupPressedRecently()) return;
    if (parcel) m.setSelectedParcel(parcel);
  };

  return (
    <Map
      ref={main ? m.mapRef : undefined}
      style={StyleSheet.absoluteFill}
      mapStyle={BASE_STYLE as any}
      logo={false}
      // plotmitrafront hides the compass and the scale bar (index.css); the (i) attribution is hidden too (user's choice)
      attribution={false}
      compass={false}
      scaleBar={false}
      touchPitch={false}
      dragPan={main}
      touchZoom={main}
      doubleTapZoom={main && m.tool === 'none'}
      touchRotate={main}
      onPress={main ? onPress : undefined}
      onRegionDidChange={main ? (e) => {
        const { zoom, center, bearing } = e.nativeEvent;
        m.setCamera(zoom, center);
        m.viewSync.current?.({ center, zoom, bearing });
        if (isLoggedIn) updateSession({ camera: { center, zoom, bearing: bearing ?? 0 } });
      } : undefined}
      onRegionIsChanging={main ? (e) => {
        const { zoom, center, bearing } = e.nativeEvent;
        m.setCamera(zoom, center);
        m.viewSync.current?.({ center, zoom, bearing });
      } : undefined}
    >
      <Camera ref={main ? m.cameraRef : undefined} initialViewState={initialView} />

      {/* Basemaps (both mounted; only one visible, so switching is instant) */}
      {(['osm', 'satellite'] as const).map((b) => (
        <RasterSource key={b} id={`basemap-${b}`} tiles={[...BASEMAPS[b].tiles]} tileSize={256} maxzoom={BASEMAPS[b].maxzoom}>
          <Layer id={`basemap-${b}-layer`} type="raster"
            layout={{ visibility: m.basemap === b && !satellite ? 'visible' : 'none' }} />
        </RasterSource>
      ))}

      {/* Historical imagery (Satellite tool) — sits right above the basemap */}
      {satellite && (
        <RasterSource key={m.waybackRelease!} id={`wayback-${m.waybackRelease}`} tiles={waybackTiles(m.waybackRelease!)}
          tileSize={256} minzoom={1} maxzoom={19}>
          <Layer id={`wayback-${m.waybackRelease}-layer`} type="raster" afterId="basemap-satellite-layer"
            paint={{ 'raster-fade-duration': 300 }} />
        </RasterSource>
      )}

      {main && (
        <>
          {authed && (
            <>
              <SourceLayers def={AUTH_SOURCES[0]} vis={vis} opacity={m.opacity} satellite={satellite} keySuffix={keySuffix} />
              <SourceLayers def={AUTH_SOURCES[1]} vis={vis} opacity={m.opacity} satellite={satellite} keySuffix={keySuffix} />
            </>
          )}

          {/* DP plan raster (GeoServer WMS through the backend, token in the URL), from zoom 15 */}
          {authed && token && (
            <RasterSource key={`dp-${token.slice(-12)}`} id="geoserver-dp-source" tiles={[DP_WMS_URL(token)]} tileSize={256}>
              {/* Below the plot boundaries, like the web app (added before all_features_fill) */}
              <Layer id="geoserver-dp-layer" type="raster" minzoom={15} beforeId="all_features_fill"
                layout={{ visibility: m.dpVisible ? 'visible' : 'none' }}
                paint={{ 'raster-opacity': m.opacity, 'raster-fade-duration': 300 }} />
            </RasterSource>
          )}

          {authed && AUTH_SOURCES.slice(2).map((def) => (
            <SourceLayers key={def.id} def={def} vis={vis} opacity={m.opacity} satellite={satellite} keySuffix={keySuffix} />
          ))}
          {/* Contours and tool overlays are re-keyed with the tile sources so that, when the
              sources remount after login, everything is re-added in this (top-most) order */}
          <SourceLayers def={CONTOUR_SOURCE} vis={vis} opacity={m.opacity} satellite={satellite} keySuffix={keySuffix} />

          {OVERLAY_IDS.map((id) => <OverlayLayers key={`${id}-${keySuffix}`} id={id} overlay={m.overlays[id] ?? null} />)}

          {/* Slope tool: arrow following the elevation chart (web SlopeTool hover marker) */}
          {m.overlays.slope?.arrow && (
            <Marker id="slope-arrow" lngLat={m.overlays.slope.arrow.coord} anchor="center">
              <View pointerEvents="none" style={{ transform: [{ rotate: `${m.overlays.slope.arrow.bearing}deg` }] }}>
                <Svg width={36} height={36} viewBox="0 0 36 36">
                  <Circle cx={18} cy={18} r={16} fill="#fff" stroke="#ec4899" strokeWidth={2.5} />
                  <Path d="M18 7 L26 24 L18 20 L10 24 Z" fill="#ec4899" />
                  <Circle cx={18} cy={18} r={3} fill="#ec4899" />
                </Svg>
              </View>
            </Marker>
          )}

          {m.selectedParcel && m.tool === 'none' && (
            <Marker id="parcel-dot" lngLat={[m.selectedParcel.coordinates.lng, m.selectedParcel.coordinates.lat]} anchor="center">
              <View style={styles.parcelDot} />
            </Marker>
          )}

          {/* "Gut 260, Village · Get report" card above the dot (web: ParcelMapPopup.jsx) */}
          {m.selectedParcel?.gut && m.tool === 'none' && (
            <ParcelPopupMarker key={parcelKey(m.selectedParcel)} parcel={m.selectedParcel} isLoggedIn={isLoggedIn} onReport={onReport} />
          )}

          {m.searchMarker?.pin && (
            <Marker key={`pin-${m.searchMarker.coord.join(',')}`} id="select-pin" lngLat={m.searchMarker.coord} anchor="bottom">
              <Svg width={27} height={41} viewBox="0 0 27 41">
                <Path d="M13.5 0C6.04 0 0 6.04 0 13.5 0 23.6 13.5 41 13.5 41S27 23.6 27 13.5C27 6.04 20.96 0 13.5 0z" fill={m.searchMarker.color} />
                <Circle cx={13.5} cy={13.5} r={5.5} fill="#fff" />
              </Svg>
            </Marker>
          )}

          {/* Searched place: a tap anywhere on the card closes it (a Marker takes one tap for the whole
              card, see ParcelMapPopup); the ✕ shows that it can be closed */}
          {m.searchMarker && !m.searchMarker.pin && (
            <Marker id="search-pin" lngLat={m.searchMarker.coord} anchor="bottom"
              onPress={() => { markPopupPress(); m.setSearchMarker(null); }}>
              <View style={styles.pinWrap}>
                <View style={styles.pinCard} accessibilityRole="button" accessibilityLabel={`Close ${m.searchMarker.title}`}>
                  <View style={styles.pinTexts}>
                    <Text style={styles.pinTitle} numberOfLines={1}>{m.searchMarker.title}</Text>
                    {!!m.searchMarker.subtitle && <Text style={styles.pinSub} numberOfLines={1}>{m.searchMarker.subtitle}</Text>}
                  </View>
                  <View style={styles.pinClose}><X size={14} color="#4b5563" strokeWidth={2.5} /></View>
                </View>
                <View style={[styles.pin, { backgroundColor: m.searchMarker.color }]} />
              </View>
            </Marker>
          )}

          {showUserLocation && <NativeUserLocation />}
        </>
      )}
    </Map>
  );
}

const styles = StyleSheet.create({
  parcelDot: {
    width: 16, height: 16, borderRadius: 8, backgroundColor: '#a855f7',
    borderWidth: 3, borderColor: '#fff', ...shadow(4),
  },
  pinWrap: { alignItems: 'center' },
  pinCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8,
    maxWidth: 240, ...shadow(6), marginBottom: 6,
  },
  pinTexts: { flexShrink: 1 },
  pinClose: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#f1f3f6', alignItems: 'center', justifyContent: 'center' },
  pinTitle: { fontSize: 13, fontWeight: '700', color: '#111827' },
  pinSub: { fontSize: 11, color: '#6b7280', marginTop: 2 },
  pin: { width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: '#fff', ...shadow(4) },
});

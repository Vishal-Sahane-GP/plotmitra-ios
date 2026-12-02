// Map sources and layers — same definitions as plotmitrafront/src/3dcomponents/addLayers.js

export const TILE_HOST = 'https://tiles.geopulsea.com';
export const MAPTILER_KEY = 'Cvd4Fv6TK1BRKeenVDTd';
export const GLYPHS = `https://api.maptiler.com/fonts/{fontstack}/{range}.pbf?key=${MAPTILER_KEY}`;
export const TEXT_FONT = ['Noto Sans Regular'];

export const DP_WMS_URL = (token: string) =>
  `https://plotmitra.geopulsea.com/api/api/wms?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.0&LAYERS=dp:dplayers&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256&SRS=EPSG:3857&FORMAT=image/png&TRANSPARENT=TRUE&STYLES=&token=${token}`;

export const BASEMAPS = {
  osm: { tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], maxzoom: 19 },
  satellite: { tiles: ['https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}'], maxzoom: 21 },
} as const;
export type Basemap = keyof typeof BASEMAPS;

export const WAYBACK_CONFIG_URL = 'https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json';
export const waybackTiles = (release: string) =>
  [`https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/${release}/{z}/{y}/{x}`];

export type LayerVisibility = {
  plu: boolean;
  rp: boolean;
  allFeatures: boolean;
  contour: boolean;
  redlineBlueline: boolean;
  congestedArea: boolean;
  hillStation: boolean;
  todZones: boolean;
  riverMh: boolean;
  waterbody: boolean;
};

export const DEFAULT_VISIBILITY: LayerVisibility = {
  plu: true,
  rp: false,
  allFeatures: true,
  contour: false,
  redlineBlueline: false,
  congestedArea: false,
  hillStation: false,
  todZones: false,
  riverMh: false,
  waterbody: false,
};

export const OVERLAY_KEYS: (keyof LayerVisibility)[] = [
  'redlineBlueline', 'congestedArea', 'hillStation', 'todZones', 'riverMh', 'waterbody',
];

type Spec = {
  id: string;
  type: 'fill' | 'line' | 'symbol' | 'raster' | 'circle';
  'source-layer'?: string;
  minzoom?: number;
  maxzoom?: number;
  filter?: any;
  paint?: Record<string, any>;
  layout?: Record<string, any>;
};

const PLU_FILL_COLOR: any = ['match', ['to-string', ['coalesce', ['get', 'broad_lu'], '']],
  'Afforestation Zone', '#2E7D32', 'Agriculture Zone G-1', '#8fff36', 'Commercial Zone', '#5daddf',
  'Defence Zone', '#f6bc99', 'Forest Zone', '#49937a', 'Gaothan', '#FBC02D', 'Green Belt Zone', '#6bc44f',
  'Green Zone G-2', '#66BB6A', 'Hill Top-Hill Slope Zone', '#81854f', 'Industrial Zone', '#ac85c6',
  'Logistic Zone', '#a09999', 'MIDC', '#e80adf', 'Public Semi-Public Zone', '#ec9dc4',
  'Public Utility Zone', '#fdc48b', 'Quarry Zone', '#A1887F', 'Residential Zone', '#ffce10',
  'SEZ', '#607D8B', 'Tourism Development Zone', '#00ACC1', 'Traffic & Transportation Zone', '#ffffff',
  'Water Body', '#a7d0fb', '#CCCCCC'];

const RP_FILL_COLOR: any = ['match', ['get', 'ZONE'],
  'Afforestation', '#4daf4a', 'Agriculture', '#5acd4b', 'COMMERCIAL', '#000a7c',
  'COMPOSED DEPO', '#ef85ba', 'Defence_Land', '#92bd4c', 'Forest', '#6e9c43',
  'Gaothan', '#ff7f00', 'Green_Belt', '#98d37a', 'Hill Station', '#ffffff',
  'Hill_Top_Hill_Slope', '#30d524', 'Industrial', '#b975c3', 'LPG_Plant', '#e84ac0',
  'MIDC', '#aa3dcb', 'OIL DEPO', '#9260cb', 'PARKING ZONE', '#6e7372',
  'Public Semi Public', '#fc49b4', 'Recreational_Ground', '#9de50e',
  'Residential', '#ffec43', 'Special Economic Zone', '#6e7372',
  'Township', '#e41a1c', 'Transportation', '#736e73', 'Water_Body', '#17c8cb', '#5fe747'];

const RP_FILL_OPACITY: any = ['match', ['get', 'ZONE'],
  'COMMERCIAL', 0.73, 'Gaothan', 0.83, 'PARKING ZONE', 0.87,
  'Public Semi Public', 0.79, 'Special Economic Zone', 0.82,
  'Transportation', 0.81, 'Hill Station', 0, 'Hill_Top_Hill_Slope', 0, 0.65];


/** Vector sources in render order. `group` decides which visibility flag controls each layer. */
export type VectorSourceDef = {
  id: string;
  path?: string;                  // tiles.geopulsea.com/<path>/{z}/{x}/{y}
  url?: string;                   // TileJSON url instead of tiles
  minzoom?: number;
  maxzoom?: number;
  layers: (Spec & { group: keyof LayerVisibility | 'always' | 'dp' })[];
};

export const PLU_SOURCE: VectorSourceDef = {
  id: 'plu1_source', path: 'plu1', minzoom: 15, maxzoom: 22,
  layers: [
    { id: 'plu1_fill', type: 'fill', 'source-layer': 'plu1', group: 'dp',
      paint: { 'fill-color': PLU_FILL_COLOR, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.4, 12, 0.6, 16, 0.4, 20, 0.8] } },
    { id: 'plu1_outline', type: 'line', 'source-layer': 'plu1', minzoom: 15, group: 'dp',
      paint: { 'line-color': '#000', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.3, 16, 0.5, 20, 1] } },
  ],
};

export const RP_SOURCE: VectorSourceDef = {
  id: 'RP_source', path: 'RP', minzoom: 15, maxzoom: 22,
  layers: [
    { id: 'RP_fill', type: 'fill', 'source-layer': 'RP', group: 'rp',
      paint: { 'fill-color': RP_FILL_COLOR, 'fill-opacity': RP_FILL_OPACITY } },
    { id: 'RP_outline', type: 'line', 'source-layer': 'RP', minzoom: 1, group: 'rp',
      paint: {
        'line-color': ['match', ['get', 'ZONE'],
          'Afforestation', '#4daf4a', 'Agriculture', '#33a02c', 'MIDC', '#bd45db',
          'Township', '#e41a1c', 'Water_Body', '#1f78b4', 'Hill Station', '#b87676',
          'Hill_Top_Hill_Slope', '#232323', 'Defence_Land', '#232323', '#232323'],
        'line-width': ['match', ['get', 'ZONE'],
          'Afforestation', 2, 'MIDC', 2, 'Township', 2, 'Special Economic Zone', 0.5, 'Hill_Top_Hill_Slope', 0.5, 1],
      } },
  ],
};

export const ADMIN_SOURCES: VectorSourceDef[] = [
  {
    id: 'all_features_source', path: 'all_features', minzoom: 14, maxzoom: 20,
    layers: [
      { id: 'all_features_fill', type: 'fill', 'source-layer': 'all_features', minzoom: 15, group: 'always',
        paint: { 'fill-color': '#000', 'fill-opacity': 0 } },
      { id: 'all_features_outline', type: 'line', 'source-layer': 'all_features', minzoom: 14, group: 'allFeatures',
        paint: { 'line-color': '#FF4242', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.8, 10, 1.5, 15, 1.5, 18, 1], 'line-opacity': 1 } },
      { id: 'all_features_labels', type: 'symbol', 'source-layer': 'all_features', minzoom: 15, maxzoom: 20, group: 'allFeatures',
        layout: {
          'text-field': ['get', 'guts'], 'text-font': TEXT_FONT,
          'text-size': ['interpolate', ['linear'], ['zoom'], 8, 9, 12, 11, 15, 13, 18, 16],
          'text-anchor': 'center', 'text-allow-overlap': false, 'text-ignore-placement': false,
          'text-padding': 2, 'symbol-spacing': 250, 'text-max-angle': 38, 'symbol-avoid-edges': true,
        },
        paint: { 'text-color': '#ff6600', 'text-halo-color': '#fff', 'text-halo-width': 2, 'text-opacity': 1 } },
    ],
  },
  {
    id: 'villagesmh_source', path: 'villagesmh', minzoom: 10, maxzoom: 15,
    layers: [
      { id: 'villagesmh_fill', type: 'fill', 'source-layer': 'villagesmh', minzoom: 15, maxzoom: 22, group: 'always',
        paint: { 'fill-color': '#000', 'fill-opacity': 0 } },
      { id: 'villagesmh_outline', type: 'line', 'source-layer': 'villagesmh', minzoom: 10, group: 'allFeatures',
        paint: { 'line-color': '#a85555', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.25, 10, 0.5, 15, 1.5, 18, 2.5], 'line-opacity': 1 } },
      { id: 'villagesmh_labels', type: 'symbol', 'source-layer': 'villagesmh', minzoom: 12, maxzoom: 17, group: 'allFeatures',
        layout: {
          'text-field': ['get', 'village'], 'text-font': TEXT_FONT,
          'text-size': ['interpolate', ['linear'], ['zoom'], 10, 10, 12, 14, 15, 18, 18, 24],
          'text-anchor': 'center', 'text-allow-overlap': false, 'text-ignore-placement': false,
          'text-padding': 2, 'symbol-spacing': 250, 'text-max-angle': 38, 'symbol-avoid-edges': true,
        },
        paint: { 'text-color': '#000', 'text-halo-color': '#fff', 'text-halo-width': 5 } },
    ],
  },
];

export const OVERLAY_SOURCES: VectorSourceDef[] = [
  {
    id: 'congested_area_source', path: 'Congested_Area', minzoom: 15, maxzoom: 22,
    layers: [{ id: 'congested_area', type: 'fill', 'source-layer': 'Congested_Area', minzoom: 15, group: 'congestedArea',
      paint: { 'fill-color': '#f97316', 'fill-opacity': 0.5 } }],
  },
  {
    id: 'hill_station_source', path: 'Hill_Station', minzoom: 15, maxzoom: 22,
    layers: [
      { id: 'hill_station', type: 'fill', 'source-layer': 'Hill_Station', minzoom: 15, group: 'hillStation',
        paint: { 'fill-color': '#22c55e', 'fill-opacity': 0.5 } },
      { id: 'hill_station_outline', type: 'line', 'source-layer': 'Hill_Station', minzoom: 15, group: 'hillStation',
        paint: { 'line-color': '#22c55e', 'line-width': 2, 'line-opacity': 1 } },
    ],
  },
  {
    id: 'todzones_source', path: 'todzones', minzoom: 15, maxzoom: 22,
    layers: [
      { id: 'todzones', type: 'fill', 'source-layer': 'todzones', minzoom: 15, group: 'todZones',
        paint: { 'fill-color': '#f43f5e', 'fill-opacity': 0 } },
      { id: 'todzones_outline', type: 'line', 'source-layer': 'todzones', minzoom: 15, group: 'todZones',
        paint: { 'line-color': '#be123c', 'line-width': 2, 'line-opacity': 1 } },
      { id: 'todzones_labels', type: 'symbol', 'source-layer': 'todzones', minzoom: 15, group: 'todZones',
        layout: { 'text-field': 'TOD Zone', 'text-font': TEXT_FONT, 'text-size': 12, 'symbol-placement': 'line', 'text-anchor': 'center', 'text-allow-overlap': false },
        paint: { 'text-color': '#be123c', 'text-halo-color': '#ffffff', 'text-halo-width': 2 } },
    ],
  },
  {
    id: 'river_mh_source', path: 'River_MH', minzoom: 15, maxzoom: 22,
    layers: [
      { id: 'river_mh', type: 'fill', 'source-layer': 'River_MH', minzoom: 15, group: 'riverMh',
        paint: { 'fill-color': '#42A5F5', 'fill-opacity': 0.5 } },
      { id: 'river_mh_outline', type: 'line', 'source-layer': 'River_MH', minzoom: 15, group: 'riverMh',
        paint: { 'line-color': '#1565C0', 'line-width': 1.5, 'line-opacity': 1 } },
    ],
  },
  {
    id: 'waterbody_source', path: 'Waterbody', minzoom: 15, maxzoom: 22,
    layers: [
      { id: 'waterbody', type: 'fill', 'source-layer': 'Waterbody', minzoom: 15, group: 'waterbody',
        paint: { 'fill-color': '#00897B', 'fill-opacity': 0.5 } },
      { id: 'waterbody_outline', type: 'line', 'source-layer': 'Waterbody', minzoom: 15, group: 'waterbody',
        paint: { 'line-color': '#004D40', 'line-width': 1.5, 'line-opacity': 1 } },
    ],
  },
  // Drawn last so it sits on top (web moves it to the top after adding)
  {
    id: 'redline_blueline_source', path: 'Redline_blueline', minzoom: 15, maxzoom: 22,
    layers: [{ id: 'redline_blueline', type: 'line', 'source-layer': 'Redline_blueline', minzoom: 15, group: 'redlineBlueline',
      paint: {
        'line-color': ['match', ['get', 'Type'], 'Red Line', '#ef4444', 'Blue Line', '#3b82f6', '#ef4444'],
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1, 15, 2, 18, 3], 'line-opacity': 1,
      } }],
  },
];

export const CONTOUR_SOURCE: VectorSourceDef = {
  id: 'contour_source', url: `https://api.maptiler.com/tiles/contours/tiles.json?key=${MAPTILER_KEY}`,
  layers: [
    { id: 'contour_lines', type: 'line', 'source-layer': 'contour', minzoom: 13, group: 'contour',
      paint: {
        'line-color': '#ffffff',
        'line-width': ['case',
          ['==', ['%', ['to-number', ['get', 'ele']], 100], 0], 0.8,
          ['==', ['%', ['to-number', ['get', 'ele']], 50], 0], 0.6, 0.3],
        'line-opacity': ['case',
          ['==', ['%', ['to-number', ['get', 'ele']], 100], 0], 0.7,
          ['==', ['%', ['to-number', ['get', 'ele']], 50], 0], 0.55, 0.35],
      } },
    { id: 'contour_labels', type: 'symbol', 'source-layer': 'contour', minzoom: 13, group: 'contour',
      filter: ['==', ['%', ['to-number', ['get', 'height']], 100], 0],
      layout: {
        'text-field': ['concat', ['to-string', ['to-number', ['get', 'height']]], 'm'], 'text-font': TEXT_FONT,
        'text-size': 11, 'symbol-placement': 'line', 'text-max-angle': 30, 'text-pitch-alignment': 'map',
      },
      paint: { 'text-color': '#a0522d', 'text-halo-color': 'rgba(255,255,255,0.85)', 'text-halo-width': 2 } },
  ],
};

/** Every vector source that needs the Authorization header (re-mounted after login) */
export const AUTH_SOURCES = [PLU_SOURCE, RP_SOURCE, ...ADMIN_SOURCES, ...OVERLAY_SOURCES];

/** Base style: basemaps are added as layers so switching never reloads the style */
export const BASE_STYLE = {
  version: 8 as const,
  glyphs: GLYPHS,
  sources: {},
  layers: [{ id: 'background', type: 'background' as const, paint: { 'background-color': '#eef5fd' } }],
};

/** Legend colours (Legend.jsx) */
export const PLU_LEGEND: Record<string, string> = {
  'Afforestation Zone': '#2E7D32', 'Agriculture Zone G-1': '#8fff36', 'Commercial Zone': '#5076f0',
  'Defence Zone': '#5D4037', 'Forest Zone': '#1B5E20', Gaothan: '#FBC02D', 'Green Belt Zone': '#43A047',
  'Green Zone G-2': '#66BB6A', 'Hill Top-Hill Slope Zone': '#81C784', 'Industrial Zone': '#B0BEC5',
  'Logistic Zone': '#90A4AE', MIDC: '#e80adf', 'Public Semi-Public Zone': '#9575CD',
  'Public Utility Zone': '#7E57C2', 'Quarry Zone': '#A1887F', 'Residential Zone': '#fdf02a',
  SEZ: '#607D8B', 'Tourism Development Zone': '#00ACC1', 'Traffic & Transportation Zone': '#ffffff',
  'Water Body': '#42A5F5',
};
export const RP_LEGEND: Record<string, string> = {
  Afforestation: '#4daf4a', Agriculture: '#5acd4b', Commercial: '#000a7c', 'Composed Depo': '#ef85ba',
  'Defence Land': '#92bd4c', Forest: '#6e9c43', Gaothan: '#ff7f00', 'Green Belt': '#98d37a',
  Industrial: '#b975c3', 'LPG Plant': '#e84ac0', MIDC: '#aa3dcb', 'Oil Depo': '#9260cb',
  'Parking Zone': '#6e7372', 'Public Semi Public': '#fc49b4', 'Recreational Ground': '#9de50e',
  Residential: '#ffec43', 'Special Economic Zone': '#6e7372', Township: '#e41a1c',
  Transportation: '#736e73', 'Water Body': '#17c8cb',
};

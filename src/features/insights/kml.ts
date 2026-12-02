// Minimal KML reader (Placemark → Point / Polygon outer ring, ExtendedData SimpleData)
export type KmlFeature =
  | { type: 'point'; name: string; lat: number; lng: number }
  | { type: 'polygon'; name: string; coords: [number, number][] };

const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<(?:\\w+:)?${name}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${name}>`, 'i'));
  return m ? m[1] : null;
};

const parseCoords = (text: string): [number, number][] =>
  text.trim().split(/\s+/).map((c) => c.split(',').map(Number)).filter((c) => c.length >= 2 && !isNaN(c[0]) && !isNaN(c[1]))
    .map((c) => [c[0], c[1]] as [number, number]);

export function parseKml(xml: string) {
  const features: KmlFeature[] = [];
  const attributes: Record<string, string> = {};
  const placemarks = xml.match(/<(?:\w+:)?Placemark\b[\s\S]*?<\/(?:\w+:)?Placemark>/gi) ?? [];
  for (const pm of placemarks) {
    const name = decode(tag(pm, 'name') ?? '') || 'Unnamed';
    for (const sd of pm.matchAll(/<(?:\w+:)?SimpleData\b[^>]*name="([^"]*)"[^>]*>([\s\S]*?)<\/(?:\w+:)?SimpleData>/gi)) {
      attributes[sd[1]] = decode(sd[2]);
    }
    const point = tag(pm, 'Point');
    if (point) {
      const c = parseCoords(tag(point, 'coordinates') ?? '')[0];
      if (c) features.push({ type: 'point', name, lng: c[0], lat: c[1] });
    }
    for (const poly of pm.match(/<(?:\w+:)?Polygon\b[\s\S]*?<\/(?:\w+:)?Polygon>/gi) ?? []) {
      const outer = tag(poly, 'outerBoundaryIs');
      const coords = parseCoords(tag(outer ?? poly, 'coordinates') ?? '');
      if (coords.length >= 3) features.push({ type: 'polygon', name, coords });
    }
  }
  return { features, attributes };
}

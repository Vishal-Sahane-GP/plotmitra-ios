import { getValidAccessToken } from '@/lib/api';
import type { Parcel } from '@/lib/types';

// Same context the web app sends with each question (utils/chatContext.js)
const OWNER_BASE = 'https://plotmitra.geopulsea.com/api';
const API_BASE = 'https://plotmitra.geopulsea.com/api/api';

const get = async (url: string, init: RequestInit = {}) => {
  const token = await getValidAccessToken();
  const res = await fetch(url, { ...init, headers: { ...(init.headers as object), Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
};
const sqm = (u?: string) => (u && u.includes('चौ') ? 'per sq.m' : u || 'per sq.m');

async function owners(p: Parcel) {
  if (!p.gut || !p.village) return null;
  try {
    const q = new URLSearchParams({ district_name: p.district || '', taluka_name: p.taluka || '', village_name: p.village || '', gut_number: p.gut || '' });
    const json = await get(`${OWNER_BASE}/land/owners?${q}`);
    const list = (json.owners || []).filter((o: any) => o.owner_name && o.owner_name !== 'No Owner').map((o: any) => ({
      name: o.owner_name, area_hectares: o.area, hissa: o.hissa, khata_no: o.khata_no, pot_kharaba: o.pot_kharaba,
    }));
    return list.length ? { count: json.count, list } : null;
  } catch { return null; }
}

async function rate(p: Parcel) {
  const village = p.villageEn || p.village;
  if (!village) return null;
  try {
    const q = new URLSearchParams({ village, taluka: p.talukaEn || p.taluka || '', district: p.districtEn || p.district || '', year: '2026-2027' });
    if (p.gut) q.set('survey_no', p.gut);
    const json = await get(`${API_BASE}/asr/rates?${q}`);
    const urban = (json.urban_rates || []).map((r: any) => {
      const o: Record<string, unknown> = { subdivision: r.subdivision, unit: sqm(r.unit) };
      ['open_land', 'residential', 'office', 'shop', 'industrial'].forEach((k) => { if (r[k] > 0) o[k] = r[k]; });
      return o;
    });
    const rural = (json.rural_rates || []).map((r: any) => ({ type: r.assessment_type, range: r.assessment_range, rate: r.rate, unit: sqm(r.unit) }));
    const inf = (json.inf_rates || []).map((r: any) => ({ location: r.location, subdivision: r.subdivision, rate: r.rate, unit: sqm(r.unit) }));
    return {
      village: json.village_matched, taluka: json.taluka, district: json.district, exact_gut: !!json.survey_no,
      urban_rates: urban.length ? urban : null, rural_rates: rural.length ? rural : null, inf_rates: inf.length ? inf : null,
    };
  } catch { return null; }
}

async function affected(p: Parcel) {
  const { lat, lng } = p.coordinates ?? {};
  if (lat == null || lng == null) return null;
  try {
    const json = await get(`${API_BASE}/spatial/intersect`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ geometry: { type: 'Point', coordinates: [lng, lat] } }),
    });
    if (!json.results || json.layers_matched === 0) return null;
    return json.results.map((r: any) => r.layer);
  } catch { return null; }
}

export async function gatherParcelContext(p: Parcel | null) {
  if (!p) return null;
  const [o, r, a] = await Promise.all([owners(p), rate(p), affected(p)]);
  return {
    parcel: { gut: p.gut, villageEn: p.villageEn || p.village, talukaEn: p.talukaEn || p.taluka, districtEn: p.districtEn || p.district },
    owner_count: o ? o.count : 0,
    owners: o ? o.list : null,
    rate: r,
    affected: a,
  };
}

import { useEffect, useState } from 'react';
import { downloadAndShare, errorCode } from '@/lib/planRequest';

export const PDF_GENERATE_API = 'https://plotmitra.geopulsea.com/api/api/pdf/generate';
export const KML_GENERATE_API = 'https://plotmitra.geopulsea.com/api/api/kml/generate';
export const DPPDF_GENERATE_API = 'https://plotmitra.geopulsea.com/api/api/dppdf/generate';

export type FileKind = 'pdf' | 'dppdf' | 'kml';
export const FILE_TYPES: Record<FileKind, { label: string; api: string; ext: string; extraBody: object }> = {
  pdf: { label: 'PDF', api: PDF_GENERATE_API, ext: 'pdf', extraBody: { edge_buffer: 10 } },
  kml: { label: 'KML', api: KML_GENERATE_API, ext: 'kml', extraBody: {} },
  dppdf: { label: 'DP PDF', api: DPPDF_GENERATE_API, ext: 'pdf', extraBody: { edge_buffer: 20 } },
};

type PlotRef = { gut: string | null; village: string | null; taluka: string | null; district: string | null };

export async function downloadPlotFile(plot: PlotRef, kind: FileKind) {
  const t = FILE_TYPES[kind];
  const suffix = kind === 'dppdf' ? '_DP' : '';
  return downloadAndShare(
    t.api,
    { gut_number: plot.gut, village: plot.village, taluka: plot.taluka, district: plot.district, ...t.extraBody },
    `Gut_${plot.gut}_${plot.village}_${plot.taluka}${suffix}.${t.ext}`,
  );
}

/** error: null | REQUIRES_PLAN | FREE_TRIAL_EXPIRED | DOWNLOAD_FAILED */
export function usePlotDownload(plot: PlotRef | null, kind: FileKind) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setError(null); }, [plot?.gut, plot?.village]);

  const download = async () => {
    if (loading || !plot) return false;
    setError(null);
    setLoading(true);
    try {
      await downloadPlotFile(plot, kind);
      return true;
    } catch (e) {
      const code = errorCode(e);
      setError(code === 'REQUIRES_PLAN' || code === 'FREE_TRIAL_EXPIRED' ? code : 'DOWNLOAD_FAILED');
      return false;
    } finally {
      setLoading(false);
    }
  };
  return { download, loading, error };
}

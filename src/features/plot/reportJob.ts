import { useSyncExternalStore } from 'react';
import type { File } from 'expo-file-system';
import { notifySuccess } from '@/lib/events';
import {
  errorCode, fetchFileBytes, isLockError, REPORTS_LABEL, saveToReports, writeCacheFile,
} from '@/lib/planRequest';
import { FILE_TYPES } from './usePlotDownload';

/**
 * The one "Get report" PDF that is being made (map popup → ReportStatusCard).
 * Kept outside React so the card and the popup show the same state, and it survives the popup
 * closing when another plot is tapped.
 */

export type ReportPlot = { key: string; label: string; gut: string | null; village: string | null; taluka: string | null; district: string | null };

export type ReportState =
  | { status: 'idle' }
  | { status: 'running'; key: string; label: string; slow: boolean }
  /** savedIn: "Files › PlotMitra", null when saving to Documents failed and only the cache copy exists */
  | { status: 'done'; label: string; fileName: string; cache: File; saved: File | null; savedIn: string | null }
  | { status: 'error'; label: string; code: string; plot: ReportPlot };

/** After this long the card says it is taking longer than usual (Keep waiting / Cancel) */
const SLOW_MS = 60_000;
let state: ReportState = { status: 'idle' };
const listeners = new Set<() => void>();
const set = (next: ReportState) => { state = next; listeners.forEach((l) => l()); };

let current: AbortController | null = null;
let slowTimer: ReturnType<typeof setTimeout> | undefined;

async function start(plot: ReportPlot) {
  if (state.status === 'running') return;
  const ctrl = new AbortController();
  current = ctrl;
  set({ status: 'running', key: plot.key, label: plot.label, slow: false });
  clearTimeout(slowTimer);
  slowTimer = setTimeout(() => {
    if (current === ctrl && state.status === 'running') set({ ...state, slow: true });
  }, SLOW_MS);

  try {
    const t = FILE_TYPES.pdf;
    const bytes = await fetchFileBytes(t.api,
      { gut_number: plot.gut, village: plot.village, taluka: plot.taluka, district: plot.district, ...t.extraBody },
      ctrl.signal);
    if (current !== ctrl) return;
    // Same name as the Download panel's PDF
    const name = `Gut_${plot.gut}_${plot.village}_${plot.taluka}.pdf`;
    // iPhone: straight into Documents (Files › PlotMitra), no folder picker; cache copy only if that fails
    const saved = await saveToReports(bytes, name);
    const file = saved ?? await writeCacheFile(bytes, name);
    if (current !== ctrl) return;
    set({ status: 'done', label: plot.label, fileName: file.name, cache: file, saved, savedIn: saved ? REPORTS_LABEL : null });
  } catch (e) {
    if (current !== ctrl) return; // cancelled
    const code = errorCode(e);
    set({ status: 'error', label: plot.label, code: isLockError(code) ? code : 'DOWNLOAD_FAILED', plot });
  } finally {
    if (current === ctrl) { current = null; clearTimeout(slowTimer); }
  }
}

export const reportJob = {
  get: () => state,
  subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  start,
  cancel() {
    current?.abort();
    current = null;
    clearTimeout(slowTimer);
    set({ status: 'idle' });
  },
  keepWaiting() {
    if (state.status === 'running') set({ ...state, slow: false });
  },
  retry() {
    if (state.status === 'error') { const { plot } = state; set({ status: 'idle' }); start(plot); }
  },
  /** Closes the card. A finished report counts as a "good moment" for the rating prompt, as before. */
  dismiss() {
    if (state.status === 'running') return;
    if (state.status === 'done') notifySuccess();
    set({ status: 'idle' });
  },
};

export const useReportJob = () => useSyncExternalStore(reportJob.subscribe, reportJob.get);

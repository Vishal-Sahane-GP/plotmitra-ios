import { AppState, Dimensions, Platform, type AppStateStatus } from 'react-native';
import * as Application from 'expo-application';
import { API_ROOT } from './config';
import { getValidAccessToken } from './api';

// Same backend calls as the web app (plotmitrafront/src/services/analytics.js):
// a visit (session) on map open, events for layer / basemap / search / zoom, and a 30s heartbeat.
// All three endpoints need the login token, so nothing is sent while logged out.
const ANALYTICS_API = `${API_ROOT}/analytics`;
const HEARTBEAT_MS = 30_000;
// Back from the background after this long → counted as a new visit
const NEW_SESSION_AFTER_MS = 30 * 60_000;

type Location = { lat: number; lng: number; zoom: number };

/** Mobile UA, so the backend's parser records device "Android" / OS version instead of "Desktop" */
function userAgent() {
  const version = Application.nativeApplicationVersion ?? '0';
  if (Platform.OS === 'android') {
    const model = (Platform.constants as { Model?: string }).Model ?? 'Android';
    return `Mozilla/5.0 (Linux; Android ${Platform.Version}; ${model}) AppleWebKit/537.36 (KHTML, like Gecko) Mobile PlotMitraApp/${version}`;
  }
  return `Mozilla/5.0 (iPhone; CPU iPhone OS ${String(Platform.Version).replace(/\./g, '_')} like Mac OS X) Mobile PlotMitraApp/${version}`;
}

/**
 * Fire-and-forget POST. No token-refresh retry on 401: the backend also answers 401 when a
 * token lacks user_id, and retrying every event would hammer /auth/refresh.
 */
async function post(path: string, body: object): Promise<any | null> {
  try {
    const token = await getValidAccessToken();
    if (!token) return null;
    const res = await fetch(`${ANALYTICS_API}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    return res.ok ? await res.json().catch(() => ({})) : null;
  } catch {
    return null;
  }
}

class AnalyticsService {
  private sessionId: string | null = null;
  private userId: number | null = null;
  // Foreground time only: time before the last pause + time since the last resume
  private activeMs = 0;
  private activeSince: number | null = null;
  private starting: Promise<void> | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private backgroundAt: number | null = null;
  private appStateSub: { remove: () => void } | null = null;

  /** Start a visit. Called when a logged-in user opens the map, and after login. */
  startSession() {
    this.starting ??= this.doStart().finally(() => { this.starting = null; });
    return this.starting;
  }

  private async doStart() {
    this.stopHeartbeat();
    this.sessionId = null;
    const { width, height } = Dimensions.get('screen');
    const locale = Intl.DateTimeFormat().resolvedOptions();
    const data = await post('/track/visit', {
      entry_url: 'plotmitra://map',
      user_agent: userAgent(),
      referrer: null,
      screen_width: Math.round(width),
      screen_height: Math.round(height),
      language: locale.locale,
      timezone: locale.timeZone,
    });
    if (!data?.session_id) return;
    this.sessionId = data.session_id;
    this.userId = data.user_id ?? this.userId;
    this.activeMs = 0;
    this.activeSince = Date.now();
    this.startHeartbeat();
    this.watchAppState();
  }

  /** Logout / session ended */
  endSession() {
    this.stopHeartbeat();
    this.appStateSub?.remove();
    this.appStateSub = null;
    this.sessionId = null;
    this.userId = null;
    this.backgroundAt = null;
  }

  trackEvent(eventType: string, eventCategory: string, eventName: string, eventData: object | null = null, location: Location | null = null) {
    if (!this.sessionId) return;
    post('/track/event', {
      session_id: this.sessionId,
      user_id: this.userId,
      event_type: eventType,
      event_category: eventCategory,
      event_name: eventName,
      event_data: eventData,
      ...(location ? { latitude: location.lat, longitude: location.lng, zoom_level: location.zoom } : {}),
    });
  }

  private sendHeartbeat() {
    if (!this.sessionId) return;
    post('/track/heartbeat', {
      session_id: this.sessionId,
      user_id: this.userId,
      duration: Math.floor((this.activeMs + (this.activeSince ? Date.now() - this.activeSince : 0)) / 1000),
    });
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeat = setInterval(() => this.sendHeartbeat(), HEARTBEAT_MS);
  }

  private stopHeartbeat() {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
  }

  /** Pause the heartbeat in the background, so time with the app closed isn't counted as use */
  private watchAppState() {
    if (this.appStateSub) return;
    this.appStateSub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (!this.sessionId && !this.backgroundAt) return;
      if (state === 'active') {
        const away = this.backgroundAt ? Date.now() - this.backgroundAt : 0;
        this.backgroundAt = null;
        if (away > NEW_SESSION_AFTER_MS || !this.sessionId) this.startSession();
        else { this.activeSince = Date.now(); this.startHeartbeat(); }
      } else if (state === 'background' && this.backgroundAt == null) {
        this.sendHeartbeat();
        this.stopHeartbeat();
        if (this.activeSince) this.activeMs += Date.now() - this.activeSince;
        this.activeSince = null;
        this.backgroundAt = Date.now();
      }
    });
  }
}

export const analytics = new AnalyticsService();

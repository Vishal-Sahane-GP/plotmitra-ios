import * as Location from 'expo-location';
import { api } from './api';

// Saves the user's GPS position on their user record (web: LocationPrompt.jsx +
// analytics.saveUserLocation). Runs once per app open / login; no UI of its own,
// the system permission dialog is the only prompt.
const CAPTURE_MS = 10_000; // watch GPS for 10s, keep the most accurate reading

type Fix = { latitude: number; longitude: number; accuracy: number };

function captureBestLocation(): Promise<Fix | null> {
  return new Promise((resolve) => {
    let best: Fix | null = null;
    let sub: Location.LocationSubscription | null = null;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      sub?.remove();
      resolve(best);
    };
    const timer = setTimeout(finish, CAPTURE_MS);
    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 0 },
      ({ coords }) => {
        // The backend requires accuracy (metres), so readings without it are skipped
        const acc = coords.accuracy;
        if (acc == null || !Number.isFinite(acc)) return;
        if (!best || acc < best.accuracy) {
          best = { latitude: coords.latitude, longitude: coords.longitude, accuracy: acc };
        }
      },
      () => { clearTimeout(timer); finish(); },
    )
      .then((s) => { if (done) s.remove(); else sub = s; })
      .catch(() => { clearTimeout(timer); finish(); });
  });
}

/**
 * Same rules as the web app: permission already granted → silent capture;
 * never asked → the system dialog; denied before → do nothing (no repeated nagging).
 */
export async function saveUserLocation() {
  try {
    let { status } = await Location.getForegroundPermissionsAsync();
    if (status === Location.PermissionStatus.UNDETERMINED) {
      ({ status } = await Location.requestForegroundPermissionsAsync());
    }
    if (status !== Location.PermissionStatus.GRANTED) return;
    if (!(await Location.hasServicesEnabledAsync())) return; // GPS switched off

    const fix = await captureBestLocation();
    if (!fix) return;
    await api('/users/location', {
      body: { latitude: fix.latitude, longitude: fix.longitude, accuracy: fix.accuracy },
    });
  } catch {
    // best effort: a failed save never bothers the user
  }
}

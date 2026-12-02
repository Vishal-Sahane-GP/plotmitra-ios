import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Tokens go in the device keystore; plain flags go in AsyncStorage.
const ACCESS = 'authToken';
const REFRESH = 'refreshToken';
const MOBILE = 'userMobile';
const WELCOME_SEEN = 'pm_welcome_seen';

export type Tokens = { access: string; refresh: string | null };

// The map needs the current access token for tile requests; notify it on every change.
let currentAccess: string | null = null;
const tokenListeners = new Set<(t: string | null) => void>();
const setCurrent = (t: string | null) => {
  currentAccess = t;
  tokenListeners.forEach((l) => l(t));
};
export const getCurrentAccessToken = () => currentAccess;
export const onAccessTokenChange = (fn: (t: string | null) => void) => {
  tokenListeners.add(fn);
  return () => { tokenListeners.delete(fn); };
};

export async function loadTokens(): Promise<Tokens | null> {
  const access = await SecureStore.getItemAsync(ACCESS);
  if (!access) return null;
  if (access !== currentAccess) setCurrent(access);
  return { access, refresh: await SecureStore.getItemAsync(REFRESH) };
}

export async function saveTokens(access: string, refresh?: string | null) {
  await SecureStore.setItemAsync(ACCESS, access);
  if (refresh) await SecureStore.setItemAsync(REFRESH, refresh);
  setCurrent(access);
}

export async function clearAuth() {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS),
    SecureStore.deleteItemAsync(REFRESH),
    AsyncStorage.removeItem(MOBILE),
  ]);
  setCurrent(null);
}

export const saveMobile = (mobile: string) => AsyncStorage.setItem(MOBILE, mobile);
export const loadMobile = () => AsyncStorage.getItem(MOBILE);

export const markWelcomeSeen = () => AsyncStorage.setItem(WELCOME_SEEN, '1');
export const isWelcomeSeen = async () => (await AsyncStorage.getItem(WELCOME_SEEN)) === '1';
export const clearWelcomeSeen = () => AsyncStorage.removeItem(WELCOME_SEEN);

/** Seconds-since-epoch expiry from a JWT, or null if unreadable. */
export function tokenExpiry(token: string): number | null {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(globalThis.atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '=')));
    return typeof json.exp === 'number' ? json.exp : null;
  } catch {
    return null;
  }
}

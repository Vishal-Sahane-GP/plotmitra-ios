import AsyncStorage from '@react-native-async-storage/async-storage';

// Small synchronous key/value cache over AsyncStorage, for flags the web app kept
// in localStorage (welcome seen, feedback prompt dates…). Call hydrateKv() once at startup.
const PREFIX = 'pm_';
const mem = new Map<string, string>();

export async function hydrateKv() {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
  const pairs = await AsyncStorage.multiGet(keys);
  pairs.forEach(([k, v]) => { if (v != null) mem.set(k, v); });
}

export const kv = {
  get: (key: string) => mem.get(PREFIX + key) ?? null,
  getNumber: (key: string) => Number(mem.get(PREFIX + key)) || 0,
  set: (key: string, value: string | number) => {
    const v = String(value);
    mem.set(PREFIX + key, v);
    AsyncStorage.setItem(PREFIX + key, v).catch(() => {});
  },
  remove: (key: string) => {
    mem.delete(PREFIX + key);
    AsyncStorage.removeItem(PREFIX + key).catch(() => {});
  },
};

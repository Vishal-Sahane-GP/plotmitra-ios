import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { authApi, getValidAccessToken, refreshAccessToken, setSessionExpiredHandler, type UserProfile } from '@/lib/api';
import { clearAuth, clearWelcomeSeen, getCurrentAccessToken, markWelcomeSeen, isWelcomeSeen, loadTokens, onAccessTokenChange, saveMobile, saveTokens, tokenExpiry } from '@/lib/storage';
import { clearBookmarkCache, prefetchBookmarks } from '@/lib/bookmarks';
import { clearRequestCache } from '@/lib/useCachedRequest';
import { hydrateKv } from '@/lib/kv';
import { clearSession, loadSession } from '@/lib/session';
import { analytics } from '@/lib/analytics';
import { watchPurchases } from '@/lib/applePay';
import { clearConsentPending } from '@/lib/consentApi';

type AuthState = {
  ready: boolean;          // startup checks finished
  isLoggedIn: boolean;
  showWelcome: boolean;    // first open, or a saved login that can't be renewed
  user: UserProfile | null;
  completeLogin: (mobile: string, access: string, refresh: string) => Promise<void>;
  logout: () => Promise<void>;
  dismissWelcome: () => void;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      setUser(await authApi.me());
    } catch {
      // keep the last known profile on network errors; 401s end the session via the handler
    }
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      clearBookmarkCache();
      clearRequestCache();
      clearSession();
      clearWelcomeSeen();
      setIsLoggedIn(false);
      setUser(null);
      setShowWelcome(true);
    });
    (async () => {
      try {
        // Map snapshot is read here too, so the map mounts (after `ready`) already where the user left it
        await Promise.all([hydrateKv().catch(() => {}), loadSession()]);
        const tokens = await loadTokens();
        const exp = tokens ? tokenExpiry(tokens.access) : null;
        const dead = !tokens || (!tokens.refresh && (!exp || exp * 1000 < Date.now()));
        if (tokens && dead) await clearAuth();
        if (!dead && (await getValidAccessToken())) {
          setIsLoggedIn(true);
          refreshUser();
          prefetchBookmarks();
        } else {
          // Only a login that is really gone forgets the map; offline renewal failures keep it
          if (!tokens || dead) clearSession();
          setShowWelcome(tokens ? true : !(await isWelcomeSeen()));
        }
      } catch {
        // storage failed: start logged out instead of hanging on the splash
        clearSession();
        setShowWelcome(true);
      } finally {
        setReady(true);
      }
    })();
    return () => setSessionExpiredHandler(null);
  }, [refreshUser]);

  // Analytics visit + heartbeat while logged in (the backend only accepts them with a token)
  useEffect(() => {
    if (isLoggedIn) analytics.startSession();
    else analytics.endSession();
  }, [isLoggedIn]);

  // Renew the access token a minute before it expires, so map tiles keep loading
  useEffect(() => {
    if (!isLoggedIn) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = (token: string | null) => {
      if (timer) clearTimeout(timer);
      const exp = token ? tokenExpiry(token) : null;
      if (!exp) return;
      const ms = Math.max(5_000, exp * 1000 - Date.now() - 60_000);
      timer = setTimeout(() => { refreshAccessToken(); }, Math.min(ms, 2_147_000_000));
    };
    schedule(getCurrentAccessToken());
    const off = onAccessTokenChange(schedule);
    return () => { off(); if (timer) clearTimeout(timer); };
  }, [isLoggedIn]);

  // Re-check plan when the app comes back to the foreground (e.g. after paying)
  useEffect(() => {
    if (!isLoggedIn) return;
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refreshUser(); });
    return () => sub.remove();
  }, [isLoggedIn, refreshUser]);

  // Purchases that could not be completed earlier, or were approved later by a parent
  const userId = isLoggedIn ? user?.id : undefined;
  useEffect(() => (userId ? watchPurchases(userId, refreshUser) : undefined), [userId, refreshUser]);

  const completeLogin = useCallback(async (mobile: string, access: string, refresh: string) => {
    await saveTokens(access, refresh);
    await saveMobile(mobile);
    setIsLoggedIn(true);
    setShowWelcome(false);
    clearRequestCache();
    refreshUser();
    prefetchBookmarks();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    await clearAuth();
    clearBookmarkCache();
    clearRequestCache();
    clearSession();
    // A Terms acceptance still waiting to be sent belonged to this login
    clearConsentPending();
    await clearWelcomeSeen();
    setIsLoggedIn(false);
    setUser(null);
    setShowWelcome(true);
  }, []);

  const dismissWelcome = useCallback(() => {
    markWelcomeSeen();
    setShowWelcome(false);
  }, []);

  const value = useMemo(
    () => ({ ready, isLoggedIn, showWelcome, user, completeLogin, logout, dismissWelcome, refreshUser }),
    [ready, isLoggedIn, showWelcome, user, completeLogin, logout, dismissWelcome, refreshUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

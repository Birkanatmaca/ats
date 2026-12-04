import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, onSessionEnded } from "@/shared/api/client";
import type { AuthSession } from "@/shared/api/types";
import { stopDriverLocationTask } from "@/features/transport/driverLocationTask";
import { clearAuthSession, readAuthSession, storeAuthSession } from "@/shared/auth/session";
import { unregisterStoredPushToken } from "@/shared/push/pushTokenRegistry";

type AuthContextValue = {
  session: AuthSession | null;
  loading: boolean;
  signIn: (session: AuthSession) => Promise<void>;
  /** Yalnızca bu cihazdaki oturumu kapatır. */
  signOut: () => Promise<void>;
  /** Tüm cihazlardaki oturumları kapatır; bu cihazdan da çıkılır. */
  signOutAll: () => Promise<void>;
  refreshSession: () => Promise<AuthSession | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      const stored = await readAuthSession();
      setSession(stored);
      setLoading(false);
    })();
  }, []);

  const signIn = useCallback(async (next: AuthSession) => {
    await storeAuthSession(next);
    setSession(next);
  }, []);

  // Oturum başka cihazdan kapatıldıysa (401 + başarısız yenileme) API katmanı saklanan oturumu
  // siler; burada bellekteki oturum da temizlenir ve (app) düzeni giriş ekranına yönlendirir.
  useEffect(
    () =>
      onSessionEnded(() => {
        void stopDriverLocationTask().catch(() => undefined);
        queryClient.clear();
        setSession(null);
      }),
    [queryClient]
  );

  const endSession = useCallback(
    async (allDevices: boolean) => {
      try {
        await unregisterStoredPushToken();
      } catch {
        /* ignore unregister errors */
      }
      try {
        await (allDevices ? api.logoutAll() : api.logout());
      } catch {
        /* ignore network errors on logout */
      }
      await stopDriverLocationTask();
      await clearAuthSession();
      queryClient.clear();
      setSession(null);
    },
    [queryClient]
  );

  const signOut = useCallback(() => endSession(false), [endSession]);
  const signOutAll = useCallback(() => endSession(true), [endSession]);

  const refreshSession = useCallback(async () => {
    const stored = await readAuthSession();
    setSession(stored);
    return stored;
  }, []);

  const value = useMemo(
    () => ({ session, loading, signIn, signOut, signOutAll, refreshSession }),
    [session, loading, signIn, signOut, signOutAll, refreshSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}

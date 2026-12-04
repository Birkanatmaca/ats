import type { AuthSession } from "../lib/api";
import { api, clearAuthSession, endLocalSession } from "../lib/api";

export function handleLogout(setSession: (session: AuthSession | null) => void) {
  void api.logout().catch(() => undefined);
  clearAuthSession();
  setSession(null);
}

/**
 * Tüm cihazlardaki oturumları kapatır. İstek başarısız olsa da (normal çıkıştaki gibi) yerel
 * oturum silinir; App oturum-sonu olayını dinleyip giriş ekranına döner.
 */
export async function logoutAllDevices() {
  await api.logoutAll().catch(() => undefined);
  endLocalSession();
}

export const LOGOUT_ALL_CONFIRM_MESSAGE =
  "Bu hesabın açık olduğu tüm telefon, tablet ve tarayıcılardaki oturumlar kapatılacak. Devam edilsin mi?";

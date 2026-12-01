import { useSyncExternalStore } from "react";

/**
 * Platform genelinde askıya alınmış modüller (ör. "guidance", "transport").
 * Kaynağı backend'dir (/api/v1/system/status → suspendedModules); uygulama yalnızca gizler.
 * Yeniden açmak için sunucuda SUSPENDED_MODULES değişir; uygulama güncellemesi gerekmez.
 */
export type PlatformModule = "guidance" | "transport";

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "";

let suspended: readonly string[] = [];
const listeners = new Set<() => void>();

function setSuspendedModules(next: readonly string[] | null | undefined) {
  const value = [...(next ?? [])].sort();
  if (value.join(",") === suspended.join(",")) return;
  suspended = value;
  listeners.forEach((listener) => listener());
}

/** Uygulama açılışında ve oturum değişince çağrılır. Hata olursa mevcut liste korunur. */
export async function refreshSuspendedModules() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/v1/system/status`);
    if (!response.ok) return;
    const payload = (await response.json()) as { data?: { suspendedModules?: string[] | null } };
    setSuspendedModules(payload.data?.suspendedModules);
  } catch {
    // Ağ yoksa sessizce geç; sunucu askıdaki uçları zaten reddeder.
  }
}

export function isModuleSuspended(module: PlatformModule) {
  return suspended.includes(module);
}

/** Yalnızca tek bir modül için var olan rollerin askıda olup olmadığı. */
export function isRoleSuspended(role: string) {
  if (role === "guidance") return isModuleSuspended("guidance");
  if (role === "driver") return isModuleSuspended("transport");
  return false;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Askıdaki modüller değişince bileşeni yeniden çizer. */
export function useSuspendedModules() {
  const list = useSyncExternalStore(subscribe, () => suspended);
  return { list, guidance: list.includes("guidance"), transport: list.includes("transport") };
}

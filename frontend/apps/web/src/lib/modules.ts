import { useSyncExternalStore } from "react";

/**
 * Platform genelinde askıya alınmış modüller (ör. "guidance", "transport").
 * Kaynağı backend'dir (/api/v1/system/status → suspendedModules); arayüz yalnızca gizler.
 * Yeniden açmak için sunucuda SUSPENDED_MODULES değişir, burada kod değişmez.
 */
export type PlatformModule = "scheduling" | "attendance" | "guidance" | "transport" | "billing";

let suspended: readonly string[] = [];
const listeners = new Set<() => void>();

export function setSuspendedModules(next: readonly string[] | null | undefined) {
  const value = [...(next ?? [])].sort();
  if (value.join(",") === suspended.join(",")) return;
  suspended = value;
  listeners.forEach((listener) => listener());
}

export function isModuleSuspended(module: PlatformModule) {
  return suspended.includes(module);
}

/** Yalnızca tek bir modül için var olan rollerin modülü. */
export function roleModule(role: string): PlatformModule | null {
  if (role === "guidance") return "guidance";
  if (role === "driver") return "transport";
  return null;
}

export function isRoleSuspended(role: string) {
  const module = roleModule(role);
  return module !== null && isModuleSuspended(module);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Askıdaki modüller değişince bileşeni yeniden çizer. */
export function useSuspendedModules() {
  const list = useSyncExternalStore(subscribe, () => suspended);
  return {
    list,
    guidance: list.includes("guidance"),
    transport: list.includes("transport"),
    isRoleSuspended: (role: string) => {
      const module = roleModule(role);
      return module !== null && list.includes(module);
    }
  };
}

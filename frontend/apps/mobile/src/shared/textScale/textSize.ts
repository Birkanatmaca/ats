import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { getTextSize, setTextSize, subscribeTextSize } from "./scale";

export type TextSize = "normal" | "large";

const STORAGE_KEY = "ogta-text-size";

/** Uygulama açılışında kayıtlı yazı boyutunu uygular. */
export async function restoreTextSize() {
  try {
    const value = await AsyncStorage.getItem(STORAGE_KEY);
    setTextSize(value === "large" ? "large" : "normal");
  } catch {
    // Kayıt okunamazsa varsayılan (normal) kalır.
  }
}

export function chooseTextSize(next: TextSize) {
  setTextSize(next);
  void AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
}

/** Seçili yazı boyutu; değişince bileşeni yeniden çizer. */
export function useTextSize(): TextSize {
  return useSyncExternalStore(subscribeTextSize, getTextSize as () => TextSize, () => "normal" as TextSize);
}

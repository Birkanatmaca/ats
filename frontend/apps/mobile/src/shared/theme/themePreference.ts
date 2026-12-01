import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";
import { Appearance, Platform, useColorScheme } from "react-native";

export type ThemePreference = "system" | "light" | "dark";

const STORAGE_KEY = "ogta-theme";

/** Android'de renkler açılışta sabitlendiği için uygulama içi tema seçimi sunulmaz. */
export const themeSwitchSupported = Platform.OS === "ios" || Platform.OS === "web";

function apply(preference: ThemePreference) {
  if (Platform.OS === "web") {
    if (typeof document !== "undefined") {
      if (preference === "system") {
        delete document.documentElement.dataset.theme;
      } else {
        document.documentElement.dataset.theme = preference;
      }
    }
    return;
  }
  if (Platform.OS === "ios") {
    Appearance.setColorScheme(preference === "system" ? "unspecified" : preference);
  }
}

export async function loadThemePreference(): Promise<ThemePreference> {
  try {
    const value = await AsyncStorage.getItem(STORAGE_KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

/** Uygulama açılışında kayıtlı tercihi uygular. */
export async function restoreThemePreference() {
  if (themeSwitchSupported) {
    apply(await loadThemePreference());
  }
}

export function useThemePreference() {
  const [preference, setPreferenceState] = useState<ThemePreference>("system");
  const systemScheme = useColorScheme();

  useEffect(() => {
    void loadThemePreference().then(setPreferenceState);
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    apply(next);
    void AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
  }, []);

  const isDark = preference === "system" ? systemScheme === "dark" : preference === "dark";
  return { preference, setPreference, isDark };
}

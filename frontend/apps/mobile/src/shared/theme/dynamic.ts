import { Appearance, DynamicColorIOS, Platform } from "react-native";

/**
 * Açık/koyu temaya göre değişen renk üretir. StyleSheet.create içinde statik olarak kullanılabilir.
 *
 * - iOS: DynamicColorIOS — sistem görünümü (veya Appearance.setColorScheme) değişince anında güncellenir.
 * - Web: CSS değişkeni — prefers-color-scheme ve <html data-theme> ile değişir.
 * - Android: uygulama açılışındaki sistem temasına göre sabitlenir (değişiklik bir sonraki açılışta geçerli olur).
 *
 * Dönüş tipi bilerek `string`: mevcut stil ve ikon prop tipleriyle uyumlu kalır;
 * iOS'ta çalışma zamanında opak bir renk nesnesidir, bu yüzden değerle string işlemi yapılmamalıdır.
 */
export function themed(light: string, dark: string): string {
  if (Platform.OS === "ios") {
    return DynamicColorIOS({ light, dark }) as unknown as string;
  }
  if (Platform.OS === "web") {
    return registerWebVariable(light, dark);
  }
  return Appearance.getColorScheme() === "dark" ? dark : light;
}

const webVariables = new Map<string, { light: string; dark: string }>();
let flushScheduled = false;

function registerWebVariable(light: string, dark: string): string {
  const name = `--og-${hash(`${light}|${dark}`)}`;
  if (!webVariables.has(name)) {
    webVariables.set(name, { light, dark });
    scheduleFlush();
  }
  return `var(${name}, ${light})`;
}

function hash(value: string) {
  let h = 5381;
  for (let i = 0; i < value.length; i++) {
    h = ((h << 5) + h + value.charCodeAt(i)) >>> 0;
  }
  return h.toString(36);
}

function scheduleFlush() {
  if (flushScheduled || typeof document === "undefined") {
    return;
  }
  flushScheduled = true;
  queueMicrotask(() => {
    flushScheduled = false;
    let element = document.getElementById("ogta-theme-vars");
    if (!element) {
      element = document.createElement("style");
      element.id = "ogta-theme-vars";
      document.head.appendChild(element);
    }
    const dark = [...webVariables].map(([name, value]) => `${name}:${value.dark};`).join("");
    // Açık değerler var() yedeğinde durur; yalnızca koyu değerler tanımlanır.
    element.textContent =
      `@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${dark}}}` + `:root[data-theme="dark"]{${dark}}`;
  });
}

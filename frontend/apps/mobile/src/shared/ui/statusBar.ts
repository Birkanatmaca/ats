import { useNavigation } from "@react-navigation/native";
import { setStatusBarStyle } from "expo-status-bar";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { Appearance, Platform, useColorScheme } from "react-native";

/**
 * Durum çubuğunun (saat, şarj, sinyal) arkasındaki zemin:
 * - "brand": renkli/koyu zemin (turuncu ya da mavi başlık, giriş ekranı) → beyaz simgeler.
 * - "content": uygulamanın tema zemini → açık temada koyu, koyu temada beyaz simgeler.
 */
export type StatusBarSurface = "brand" | "content";

type IconStyle = "light" | "dark";

/** Android'de renkler açılıştaki temaya sabitlenir (bkz. theme/dynamic.ts); simgeler de ona uyar. */
const launchScheme = Appearance.getColorScheme();

let screenStyle: IconStyle | null = null;
const overlays: { id: string; style: IconStyle }[] = [];

let appliedStyle: IconStyle | null = null;
const listeners = new Set<() => void>();

function apply() {
  const next = overlays.length > 0 ? overlays[overlays.length - 1].style : screenStyle;
  if (next && Platform.OS !== "web") {
    setStatusBarStyle(next, true);
  }
  if (next !== appliedStyle) {
    appliedStyle = next;
    listeners.forEach((listener) => listener());
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Şu an geçerli durum çubuğu simge rengi. Ekranın yanında duran sabit yüzeyler (tablet yan menüsü)
 * saatin arkasındaki zemini buna göre boyar; yoksa beyaz simgeler açık zeminde kaybolur.
 */
export function useStatusBarIcons(): IconStyle | null {
  return useSyncExternalStore(
    subscribe,
    () => appliedStyle,
    () => null
  );
}

function useIconStyle(surface: StatusBarSurface): IconStyle {
  const liveScheme = useColorScheme();
  const scheme = Platform.OS === "android" ? launchScheme : liveScheme;
  if (surface === "brand") {
    return "light";
  }
  return scheme === "dark" ? "light" : "dark";
}

type NavigationNode = {
  isFocused: () => boolean;
  getParent: () => NavigationNode | undefined;
  addListener: (event: "focus" | "blur", listener: () => void) => () => void;
};

function isDeeplyFocused(navigation: NavigationNode) {
  for (let node: NavigationNode | undefined = navigation; node; node = node.getParent()) {
    if (!node.isFocused()) {
      return false;
    }
  }
  return true;
}

/**
 * Ekran gerçekten görünürken true döner. Sekme ekranı, üstüne bir ayrıntı sayfası açıldığında
 * kendi gezgininde "odaklı" kalır; bu yüzden üst gezginler de denetlenir.
 */
function useDeepFocus() {
  const navigation = useNavigation() as unknown as NavigationNode;
  const [focused, setFocused] = useState(() => isDeeplyFocused(navigation));

  useEffect(() => {
    const update = () => setFocused(isDeeplyFocused(navigation));
    const unsubscribers: (() => void)[] = [];
    for (let node: NavigationNode | undefined = navigation; node; node = node.getParent()) {
      unsubscribers.push(node.addListener("focus", update), node.addListener("blur", update));
    }
    update();
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [navigation]);

  return focused;
}

/**
 * Ekranın durum çubuğu simge rengini belirler. Yalnızca ekran görünürken uygulanır;
 * arka planda duran sekmeler ve alttaki sayfalar rengi değiştiremez.
 */
export function useScreenStatusBar(surface: StatusBarSurface) {
  const focused = useDeepFocus();
  const style = useIconStyle(surface);

  useEffect(() => {
    if (!focused) return;
    screenStyle = style;
    apply();
  }, [focused, style]);
}

/**
 * Ekranın üstünü kaplayan katmanlar (ör. ogta.ai sohbeti) için. Açıkken ekranın rengini geçersiz kılar;
 * kapanınca alttaki ekranın rengi geri gelir.
 */
export function useOverlayStatusBar(surface: StatusBarSurface, active: boolean) {
  const id = useId();
  const style = useIconStyle(surface);

  useEffect(() => {
    if (!active) return;
    overlays.push({ id, style });
    apply();
    return () => {
      const index = overlays.findIndex((entry) => entry.id === id);
      if (index >= 0) overlays.splice(index, 1);
      apply();
    };
  }, [active, id, style]);
}

/** Kendi düzenini kuran ekranlar için bileşen biçimi. */
export function ScreenStatusBar({ surface }: { surface: StatusBarSurface }) {
  useScreenStatusBar(surface);
  return null;
}

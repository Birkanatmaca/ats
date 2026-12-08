import { WifiOff } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fetchConnectivity, isOnline, subscribeConnectivity } from "@/features/teacher/offline/netInfo";
import { tabBarClearance } from "@/shared/navigation/tabBarMetrics";
import { useIsTablet } from "@/shared/ui/useResponsiveLayout";

/**
 * Bağlantı yokken tüm rollerde, alt menünün hemen üstünde duran küçük uyarı (başlıkları örtmez). Uygulama son yüklenen bilgileri
 * göstermeye devam eder; kullanıcı bunların güncel olmayabileceğini bilir. Dokunmaları engellemez.
 */
export function OfflineBanner() {
  const insets = useSafeAreaInsets();
  const isTablet = useIsTablet();
  const [online, setOnline] = useState(true);

  useEffect(() => {
    let active = true;
    void fetchConnectivity().then((snapshot) => {
      if (active) setOnline(isOnline(snapshot));
    });
    const unsubscribe = subscribeConnectivity((snapshot) => setOnline(isOnline(snapshot)));
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  if (online) return null;

  return (
    <View pointerEvents="none" style={[styles.host, { bottom: isTablet ? insets.bottom + 16 : tabBarClearance(insets.bottom) + 8 }]}>
      <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.pill}>
        <WifiOff color="#ffffff" size={15} strokeWidth={2.4} />
        <Text numberOfLines={1} style={styles.text}>
          İnternet yok · son yüklenen bilgiler
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 0, right: 0, alignItems: "center", zIndex: 1000, elevation: 1000 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    maxWidth: "92%",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(17, 26, 51, 0.92)"
  },
  text: { flexShrink: 1, color: "#ffffff", fontSize: 13, fontWeight: "600" }
});

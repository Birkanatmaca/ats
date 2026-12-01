import { Children, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useResponsiveLayout } from "@/shared/ui/useResponsiveLayout";

/**
 * Telefonda çocukları olduğu gibi alt alta bırakır; tablette iki sütuna dağıtır.
 * Kartların yükseklikleri farklı olabildiği için satır değil sütun dizilir (boşluk kalmaz).
 */
export function TabletColumns({ children, gap = 12 }: { children: ReactNode; gap?: number }) {
  const { isTablet } = useResponsiveLayout();
  const items = Children.toArray(children);
  if (!isTablet) return <>{items}</>;

  const left = items.filter((_, index) => index % 2 === 0);
  const right = items.filter((_, index) => index % 2 === 1);
  return (
    <View style={[styles.row, { gap }]}>
      <View style={[styles.column, { gap }]}>{left}</View>
      <View style={[styles.column, { gap }]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start" },
  column: { flex: 1, minWidth: 0 }
});

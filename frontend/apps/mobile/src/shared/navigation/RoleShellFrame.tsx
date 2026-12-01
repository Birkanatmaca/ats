import { StyleSheet, View } from "react-native";
import { RoleSidebar } from "@/shared/navigation/RoleSidebar";
import type { TabbedRoleShell } from "@/shared/navigation/roleTabs";
import { colors } from "@/shared/theme/colors";
import { useIsTablet } from "@/shared/ui/useResponsiveLayout";

/**
 * Rol kabuğunun çerçevesi. Telefonda yalnızca içeriği çizer (alt sekme çubuğu kullanılır);
 * tablette solda kalıcı yan menü, sağda içerik durur. Ağaç yapısı iki durumda da aynıdır,
 * böylece ekran döndürüldüğünde ekranlar baştan kurulmaz.
 */
export function RoleShellFrame({ shell, children }: { shell: TabbedRoleShell; children: React.ReactNode }) {
  const isTablet = useIsTablet();
  return (
    <View style={styles.root}>
      {isTablet ? <RoleSidebar shell={shell} /> : null}
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: "row", backgroundColor: colors.background },
  content: { flex: 1 }
});

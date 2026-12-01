import { colors } from "@/shared/theme/colors";
import { Tabs } from "expo-router";
import { StyleSheet, View } from "react-native";
import { OgtaAiTabHost } from "@/features/ai/OgtaAiContext";
import { OgtaRoleTabBar } from "@/shared/navigation/OgtaRoleTabBar";
import { RoleTabIcon } from "@/shared/navigation/RoleTabIcon";
import { roleHiddenTabScreens, roleTabConfigs, type TabbedRoleShell } from "@/shared/navigation/roleTabs";

export function RoleTabLayout({ shell }: { shell: TabbedRoleShell }) {
  const tabs = roleTabConfigs[shell];
  const hiddenTabs = roleHiddenTabScreens[shell];

  return (
    <View style={styles.root}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarHideOnKeyboard: true,
          // İçerik çubuğun arkasından da görünür (yuvarlak köşeler ve çentik saydamdır);
          // alt boşluğu her ekran kendi kaydırma alanına ekler (Screen / HomeSheet).
          sceneStyle: { backgroundColor: colors.background }
        }}
        // ogta.ai sohbeti çubuktan önce çizilir: sayfayı kaplar ama alt çubuk üstte kalır.
        tabBar={(props) => (
          <>
            <OgtaAiTabHost />
            <OgtaRoleTabBar shell={shell} {...props} />
          </>
        )}
      >
        {tabs.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{
              title: tab.title,
              tabBarIcon: ({ focused }) => <RoleTabIcon focused={focused} icon={tab.icon} />
            }}
          />
        ))}
        {hiddenTabs.map((tab) => (
          <Tabs.Screen key={tab.name} name={tab.name} options={{ href: null, title: tab.title }} />
        ))}
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 }
});

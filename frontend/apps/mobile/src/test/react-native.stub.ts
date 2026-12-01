// Birim testleri Node ortamında çalışır; react-native'in yalnızca tema yardımcılarının
// kullandığı küçük bir yüzeyi taklit edilir (testlerde her zaman açık tema).
export const Platform = { OS: "android", select: <T,>(options: { default?: T; android?: T }) => options.android ?? options.default };
export const Appearance = { getColorScheme: () => "light" as const };
export const DynamicColorIOS = ({ light }: { light: string }) => light;

import { themed } from "./dynamic";

/**
 * OGTA tasarım sistemi — mobil renk belirteçleri.
 *
 * Palet logodan gelir: marka mavisi (#1d4ed8), mercan vurgu (#fc3e1e) ve lacivert mürekkep.
 * Açık temada soğuk beyaz zemin ve beyaz kartlar; koyu temada lacivert zemin ve bir ton açık kartlar.
 * Marka ve durum ana renkleri iki temada da aynıdır (gradyanlarda da kullanıldıkları için sabit tutulur);
 * zemin, çizgi ve metin temaya göre değişir.
 */
export const colors = {
  primary: "#1d4ed8",
  primaryLight: "#3b82f6",
  primaryDark: "#1e40af",
  /** Mor metin/ikon: koyu zeminde okunabilirlik için açılır. */
  primaryText: themed("#1e40af", "#9dbcff"),
  primarySoft: themed("#e7efff", "#1c2a4a"),
  primaryBorder: themed("#bfd3ff", "#1e40af"),

  /** Etkileşim rengi (bağlantı, seçili sekme, geri düğmesi): marka moru. */
  accent: themed("#1d4ed8", "#6c9bff"),
  accentLight: themed("#e7efff", "#1c2a4a"),
  accentSoft: themed("#bfd3ff", "#1e40af"),
  accentWarm: "#3b82f6",

  /** Mercan: yalnızca öğrenci kimliği ve küçük dikkat vurguları için. */
  coral: "#fc3e1e",
  coralWarm: "#ff8a6b",
  coralSoft: "#ffc2b0",
  coralLight: themed("#fff1ec", "rgba(252, 62, 30, 0.16)"),

  background: themed("#f6f7fa", "#0e131e"),
  surface: themed("#ffffff", "#161d2b"),
  surfaceAlt: themed("#f9fafc", "#1c2536"),
  border: themed("#e3e7ef", "#283349"),

  text: themed("#111a33", "#f6f7fa"),
  textSecondary: themed("#46506a", "#b9c2d6"),
  textMuted: themed("#5b6480", "#9aa5bd"),

  danger: "#e5484d",
  dangerSoft: themed("#fef2f2", "rgba(239, 68, 68, 0.14)"),
  success: "#12a67c",
  successSoft: themed("#ecfdf5", "rgba(16, 185, 129, 0.14)"),
  warning: "#e8930c",
  warningSoft: themed("#fffbeb", "rgba(245, 158, 11, 0.14)"),
  info: "#0284c7",
  infoSoft: themed("#f0f9ff", "rgba(14, 165, 233, 0.14)")
} as const;

/**
 * Küçük, eğlenceli vurgular için yumuşak renk çiftleri (ikon kutusu, nokta, rozet).
 * Büyük yüzeylerde kullanılmaz; kartlar beyaz kalır.
 */
export const accents = {
  blue: { fg: themed("#1d4ed8", "#8db1ff"), bg: themed("#e7efff", "#1c2a4a") },
  orange: { fg: themed("#e2401d", "#ff9a80"), bg: themed("#fff0ec", "rgba(252, 62, 30, 0.16)") },
  green: { fg: themed("#0f9a72", "#4fd6ae"), bg: themed("#e6f8f1", "rgba(18, 166, 124, 0.16)") },
  amber: { fg: themed("#c77a05", "#fbbf24"), bg: themed("#fff6e0", "rgba(232, 147, 12, 0.16)") },
  violet: { fg: themed("#7c4ddb", "#b79cff"), bg: themed("#f1eaff", "rgba(124, 77, 219, 0.18)") },
  pink: { fg: themed("#d6408f", "#f58cc4"), bg: themed("#ffeaf5", "rgba(214, 64, 143, 0.16)") }
} as const;

export type AccentName = keyof typeof accents;
const ACCENT_ORDER: AccentName[] = ["blue", "green", "violet", "amber", "pink", "orange"];

/** Bir metinden (ör. sınıf ya da öğrenci adı) her seferinde aynı vurguyu seçer. */
export function accentFor(value: string | null | undefined) {
  const text = value ?? "";
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) % 997;
  return accents[ACCENT_ORDER[hash % ACCENT_ORDER.length]];
}

/** Rol kimlik renkleri: kabuk başlıkları ve rol rozetlerinde kullanılır. */
export const roleColors = {
  student: { main: "#fc3e1e", soft: themed("#fff1ec", "rgba(252, 62, 30, 0.16)") },
  teacher: { main: "#1d4ed8", soft: themed("#e7efff", "#1c2a4a") },
  guardian: { main: "#1d4ed8", soft: themed("#e7efff", "#1c2a4a") },
  guidance: { main: "#d6409f", soft: themed("#fdf2f9", "rgba(214, 64, 159, 0.14)") },
  principal: { main: themed("#111a33", "#f6f7fa"), soft: themed("#eef1f6", "#222c40") },
  driver: { main: "#e8930c", soft: themed("#fffbeb", "rgba(245, 158, 11, 0.14)") }
} as const;

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

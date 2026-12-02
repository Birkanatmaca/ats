import {
  Award,
  Bell,
  BookOpen,
  Bus,
  FolderOpen,
  HeartHandshake,
  IdCard,
  CalendarDays,
  ClipboardCheck,
  FileText,
  GraduationCap,
  HelpCircle,
  Megaphone,
  ShieldAlert,
  BookOpenCheck,
  UserRound,
  Users,
  Wallet,
  type LucideIcon
} from "lucide-react-native";
import { colors } from "@/shared/theme/colors";
import { themed } from "@/shared/theme/dynamic";

/** "Daha Fazla" menüsü ve tablet yan menüsündeki satırların ikonları. */
export const MENU_ICONS: Record<string, LucideIcon> = {
  attendance: ClipboardCheck,
  risks: ShieldAlert,
  teachers: Users,
  schedule: CalendarDays,
  notes: FileText,
  announcements: Megaphone,
  notifications: Bell,
  support: HelpCircle,
  profile: UserRound,
  "student-imports": FileText,
  homework: BookOpen,
  academic: Award,
  grades: Award,
  life: BookOpenCheck,
  billing: Wallet,
  service: Bus,
  services: Bus,
  "live-trips": Bus,
  guardians: HeartHandshake,
  staff: IdCard,
  "guidance-cases": FolderOpen
};

export const MENU_FALLBACK_ICON: LucideIcon = GraduationCap;

export const MENU_ICON_TONES: Record<string, { bg: string; color: string }> = {
  attendance: { bg: themed("#ecfdf5", "rgba(16, 185, 129, 0.14)"), color: themed("#059669", "#34d399") },
  risks: { bg: themed("#fef2f2", "rgba(239, 68, 68, 0.14)"), color: themed("#dc2626", "#fca5a5") },
  teachers: { bg: colors.accentLight, color: colors.accent },
  schedule: { bg: themed("#f0f9ff", "rgba(14, 165, 233, 0.14)"), color: themed("#0284c7", "#38bdf8") },
  notes: { bg: themed("#f1f5ff", "#1c2a4a"), color: themed("#1d4ed8", "#8db1ff") },
  announcements: { bg: themed("#fff7ed", "rgba(245, 158, 11, 0.14)"), color: themed("#d97706", "#fbbf24") },
  notifications: { bg: themed("#fdf2f8", "rgba(214, 64, 159, 0.16)"), color: themed("#db2777", "#f472b6") },
  support: { bg: themed("#f0fdfa", "rgba(16, 185, 129, 0.14)"), color: themed("#0d9488", "#5eead4") },
  profile: { bg: themed("#f9fafc", "#1c2536"), color: colors.primaryLight },
  "student-imports": { bg: themed("#f0f9ff", "rgba(14, 165, 233, 0.14)"), color: themed("#0284c7", "#38bdf8") },
  homework: { bg: colors.accentLight, color: colors.accent },
  academic: { bg: colors.primarySoft, color: colors.primary },
  grades: { bg: colors.primarySoft, color: colors.primary },
  life: { bg: themed("#fff7ed", "rgba(245, 158, 11, 0.14)"), color: themed("#d97706", "#fbbf24") },
  billing: { bg: themed("#ecfdf5", "rgba(16, 185, 129, 0.14)"), color: themed("#059669", "#34d399") },
  service: { bg: themed("#f0f9ff", "rgba(14, 165, 233, 0.14)"), color: themed("#0284c7", "#38bdf8") },
  services: { bg: themed("#f0f9ff", "rgba(14, 165, 233, 0.14)"), color: themed("#0284c7", "#38bdf8") },
  "live-trips": { bg: themed("#fff7ed", "rgba(245, 158, 11, 0.14)"), color: themed("#d97706", "#fbbf24") },
  staff: { bg: themed("#fff6e0", "rgba(232, 147, 12, 0.16)"), color: themed("#c77a05", "#fbbf24") },
  guardians: { bg: themed("#fdf2f8", "rgba(214, 64, 159, 0.16)"), color: themed("#db2777", "#f472b6") },
  "guidance-cases": { bg: themed("#f1eaff", "rgba(124, 77, 219, 0.18)"), color: themed("#7c4ddb", "#b79cff") }
};

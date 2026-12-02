import {
  Bell,
  BookOpen,
  Bus,
  CalendarCheck,
  CalendarClock,
  Eye,
  HeartHandshake,
  LifeBuoy,
  Megaphone,
  Wallet,
  type LucideIcon
} from "lucide-react-native";
import type { NotificationTopic } from "@/shared/push/pushCategories";
import type { AccentName } from "@/shared/theme/colors";

/** Bildirim konularının simgesi ve vurgu rengi; liste ve ayar ekranında ortak kullanılır. */
export const TOPIC_META: Record<NotificationTopic, { icon: LucideIcon; accent: AccentName }> = {
  attendance: { icon: CalendarCheck, accent: "green" },
  announcements: { icon: Megaphone, accent: "amber" },
  schedule: { icon: CalendarClock, accent: "blue" },
  guidance: { icon: HeartHandshake, accent: "pink" },
  transport: { icon: Bus, accent: "orange" },
  billing: { icon: Wallet, accent: "violet" },
  support: { icon: LifeBuoy, accent: "blue" },
  homework: { icon: BookOpen, accent: "violet" },
  observation: { icon: Eye, accent: "pink" },
  general: { icon: Bell, accent: "blue" }
};

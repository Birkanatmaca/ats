import { BookOpenCheck, CalendarDays, HeartHandshake, Megaphone, Users, Wallet, type LucideIcon } from "lucide-react-native";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import type { DelegatedPage } from "@/shared/api/types";
import { useAuth } from "@/shared/auth/AuthContext";
import type { AccentName } from "@/shared/theme/colors";

export type DelegatedPageMeta = {
  key: DelegatedPage;
  label: string;
  /** Müdüre: bu yetki öğretmene ne yaptırır. */
  grantHint: string;
  icon: LucideIcon;
  accent: AccentName;
};

/**
 * Müdürün öğretmene açabildiği yönetim sayfaları. Anahtarlar backend'deki
 * domain/delegation ile aynıdır; öğretmen yönetimi ve yetki verme devredilemez.
 */
export const DELEGATED_PAGES: DelegatedPageMeta[] = [
  { key: "students", label: "Öğrenciler", grantHint: "Öğrenci ekler, bilgilerini ve sınıfını düzenler", icon: Users, accent: "blue" },
  { key: "guardians", label: "Veliler", grantHint: "Veli hesabı açar, öğrenci bağlar, şifre sıfırlar", icon: HeartHandshake, accent: "pink" },
  { key: "billing", label: "Tahsilat", grantHint: "Taksitleri görür, ödeme alır ve iptal eder", icon: Wallet, accent: "green" },
  { key: "schedule", label: "Ders programı", grantHint: "Programı oluşturur, düzenler ve yayınlar", icon: CalendarDays, accent: "violet" },
  { key: "life", label: "Okul yaşamı", grantHint: "Yemek menüsü, etüt ve kulüpleri yönetir", icon: BookOpenCheck, accent: "amber" },
  { key: "announcements", label: "Duyuru yönetimi", grantHint: "Okul adına duyuru yazar ve yayınlar", icon: Megaphone, accent: "orange" }
];

export const delegatedPagesKey = ["me.delegatedPages"] as const;
export const teacherPagesKey = (teacherId: string) => ["principal.teacherPages", teacherId] as const;

/** Oturumdaki öğretmene müdürün açtığı sayfalar; başka rollerde boş döner ve sorgu yapılmaz. */
export function useDelegatedPages() {
  const { session } = useAuth();
  // Müdür hem öğretmene hem personele sayfa açabilir.
  const isTeacher = session?.principal.role === "teacher" || session?.principal.role === "staff";
  const query = useQuery({
    queryKey: [...delegatedPagesKey, session?.principal.userId],
    queryFn: () => api.myDelegatedPages(),
    enabled: isTeacher,
    staleTime: 60_000
  });
  const granted = isTeacher ? (query.data?.pages ?? []) : [];
  return { pages: DELEGATED_PAGES.filter((page) => granted.includes(page.key)), loading: isTeacher && query.isLoading, refetch: query.refetch };
}

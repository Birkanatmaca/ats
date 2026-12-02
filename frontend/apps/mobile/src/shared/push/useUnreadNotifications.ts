import { useQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { Role } from "@/shared/api/types";

export type NotificationMode = "user" | "guardian";

/** Veli kendi bildirim ucunu kullanır; diğer roller ortak ucu. */
export function notificationModeForRole(role: Role | undefined): NotificationMode {
  return role === "guardian" ? "guardian" : "user";
}

/**
 * Okunmamış bildirim sayısı. Anahtarı bildirim listesinin önekinde durur; listede bir bildirim
 * okununca ya da silinince bu sayı da yenilenir.
 */
export function useUnreadNotifications(mode: NotificationMode, enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.notifications(mode), "unread-count"],
    queryFn: async () => {
      const items = mode === "guardian" ? await api.guardianNotifications() : await api.notifications();
      return items.filter((item) => !item.readAt).length;
    },
    enabled,
    refetchInterval: 60_000
  });
}

import { DelegatedGate } from "@/features/delegation/DelegatedGate";
import { AnnouncementsScreen } from "@/features/shared/AnnouncementsScreen";

/** Müdürün verdiği yetkiyle personelin kullandığı yönetim sayfası. */
export default function StaffManageAnnouncements() {
  return (
    <DelegatedGate page="announcements">
      <AnnouncementsScreen layout="stack" mode="principal" />
    </DelegatedGate>
  );
}

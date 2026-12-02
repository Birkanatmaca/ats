import { DelegatedGate } from "@/features/delegation/DelegatedGate";
import { AnnouncementsScreen } from "@/features/shared/AnnouncementsScreen";

/** Müdürün verdiği yetkiyle öğretmenin kullandığı yönetim sayfası. */
export default function TeacherManageAnnouncements() {
  return (
    <DelegatedGate page="announcements">
      <AnnouncementsScreen layout="stack" mode="principal" />
    </DelegatedGate>
  );
}

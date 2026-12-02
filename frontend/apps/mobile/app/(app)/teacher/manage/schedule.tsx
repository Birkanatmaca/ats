import { DelegatedGate } from "@/features/delegation/DelegatedGate";
import { PrincipalScheduleScreen } from "@/features/principal/PrincipalScheduleScreen";

/** Müdürün verdiği yetkiyle öğretmenin kullandığı yönetim sayfası. */
export default function TeacherManageSchedule() {
  return (
    <DelegatedGate page="schedule">
      <PrincipalScheduleScreen />
    </DelegatedGate>
  );
}

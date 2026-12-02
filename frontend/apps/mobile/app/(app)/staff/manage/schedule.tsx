import { DelegatedGate } from "@/features/delegation/DelegatedGate";
import { PrincipalScheduleScreen } from "@/features/principal/PrincipalScheduleScreen";

/** Müdürün verdiği yetkiyle personelin kullandığı yönetim sayfası. */
export default function StaffManageSchedule() {
  return (
    <DelegatedGate page="schedule">
      <PrincipalScheduleScreen />
    </DelegatedGate>
  );
}

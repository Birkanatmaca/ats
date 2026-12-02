import { DelegatedGate } from "@/features/delegation/DelegatedGate";
import { PrincipalStudentsScreen } from "@/features/principal/PrincipalStudentsScreen";

/** Müdürün verdiği yetkiyle personelin kullandığı yönetim sayfası. */
export default function StaffManageStudents() {
  return (
    <DelegatedGate page="students">
      <PrincipalStudentsScreen embedded />
    </DelegatedGate>
  );
}

import { DelegatedGate } from "@/features/delegation/DelegatedGate";
import { PrincipalStudentsScreen } from "@/features/principal/PrincipalStudentsScreen";

/** Müdürün verdiği yetkiyle öğretmenin kullandığı yönetim sayfası. */
export default function TeacherManageStudents() {
  return (
    <DelegatedGate page="students">
      <PrincipalStudentsScreen embedded />
    </DelegatedGate>
  );
}

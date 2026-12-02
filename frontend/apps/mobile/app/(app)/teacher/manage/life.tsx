import { DelegatedGate } from "@/features/delegation/DelegatedGate";
import { PrincipalLifeScreen } from "@/features/principal/PrincipalLifeScreen";

/** Müdürün verdiği yetkiyle öğretmenin kullandığı yönetim sayfası. */
export default function TeacherManageLife() {
  return (
    <DelegatedGate page="life">
      <PrincipalLifeScreen />
    </DelegatedGate>
  );
}

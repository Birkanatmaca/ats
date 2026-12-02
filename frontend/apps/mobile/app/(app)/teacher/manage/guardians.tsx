import { DelegatedGate } from "@/features/delegation/DelegatedGate";
import { PrincipalGuardiansScreen } from "@/features/principal/PrincipalGuardiansScreen";

/** Müdürün verdiği yetkiyle öğretmenin kullandığı yönetim sayfası. */
export default function TeacherManageGuardians() {
  return (
    <DelegatedGate page="guardians">
      <PrincipalGuardiansScreen />
    </DelegatedGate>
  );
}

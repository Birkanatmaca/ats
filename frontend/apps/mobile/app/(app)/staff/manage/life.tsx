import { DelegatedGate } from "@/features/delegation/DelegatedGate";
import { PrincipalLifeScreen } from "@/features/principal/PrincipalLifeScreen";

/** Müdürün verdiği yetkiyle personelin kullandığı yönetim sayfası. */
export default function StaffManageLife() {
  return (
    <DelegatedGate page="life">
      <PrincipalLifeScreen />
    </DelegatedGate>
  );
}

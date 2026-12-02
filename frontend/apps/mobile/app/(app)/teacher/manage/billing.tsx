import { DelegatedGate } from "@/features/delegation/DelegatedGate";
import { PrincipalBillingScreen } from "@/features/principal/PrincipalBillingScreen";

/** Müdürün verdiği yetkiyle öğretmenin kullandığı yönetim sayfası. */
export default function TeacherManageBilling() {
  return (
    <DelegatedGate page="billing">
      <PrincipalBillingScreen />
    </DelegatedGate>
  );
}

import { DelegatedGate } from "@/features/delegation/DelegatedGate";
import { PrincipalBillingScreen } from "@/features/principal/PrincipalBillingScreen";

/** Müdürün verdiği yetkiyle personelin kullandığı yönetim sayfası. */
export default function StaffManageBilling() {
  return (
    <DelegatedGate page="billing">
      <PrincipalBillingScreen />
    </DelegatedGate>
  );
}

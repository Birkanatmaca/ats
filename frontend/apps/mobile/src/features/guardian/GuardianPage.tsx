import type { ReactNode } from "react";
import { ChildSelector } from "@/features/guardian/ChildSelector";
import { useGuardian } from "@/features/guardian/GuardianContext";
import { EmptyState } from "@/shared/ui/EmptyState";
import { PageSheet } from "@/shared/ui/PageSheet";

type Props = {
  title: string;
  /** Verilmezse seçili öğrencinin adı ve sınıfı yazılır. */
  subtitle?: string;
  /** Başlığın altında, renkli alanda duran özet (ör. SheetStats). */
  header?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  children: ReactNode;
};

/**
 * Veli sayfalarının ortak düzeni: mavi başlık, altında (birden çok çocuk varsa) çocuk seçici ve içerik.
 * Hesaba bağlı öğrenci yoksa içerik yerine açıklama gösterir.
 */
export function GuardianPage({ title, subtitle, header, refreshing, onRefresh, children }: Props) {
  const { selectedChild, loading } = useGuardian();
  const childLine = selectedChild ? `${selectedChild.fullName} · ${selectedChild.className}` : undefined;

  return (
    <PageSheet
      header={selectedChild ? header : undefined}
      refreshing={refreshing}
      subtitle={subtitle ?? childLine}
      title={title}
      onRefresh={onRefresh}
    >
      <ChildSelector />
      {selectedChild || loading ? (
        children
      ) : (
        <EmptyState
          message="Çocuğunuzu görebilmek için okul yönetiminin hesabınızı öğrenciyle eşleştirmesi gerekir."
          title="Bu hesaba bağlı öğrenci yok"
        />
      )}
    </PageSheet>
  );
}

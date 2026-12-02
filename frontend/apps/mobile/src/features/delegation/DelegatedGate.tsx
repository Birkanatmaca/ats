import type { ReactNode } from "react";
import { DELEGATED_PAGES, useDelegatedPages } from "@/features/delegation/delegatedPages";
import type { DelegatedPage } from "@/shared/api/types";
import { EmptyState } from "@/shared/ui/EmptyState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";

/**
 * Öğretmenin yetkiyle açtığı yönetim sayfasını sarar. Yetki geri alınmışsa sayfa yerine açıklama
 * gösterir; asıl denetim backend'dedir, burası yalnızca boş ya da hatalı ekranı önler.
 */
export function DelegatedGate({ page, children }: { page: DelegatedPage; children: ReactNode }) {
  const { pages, loading } = useDelegatedPages();
  const meta = DELEGATED_PAGES.find((item) => item.key === page);

  if (loading) {
    return (
      <PageSheet layout="stack" title={meta?.label ?? "Yönetim"}>
        <LoadingBlock />
      </PageSheet>
    );
  }
  if (!pages.some((item) => item.key === page)) {
    return (
      <PageSheet layout="stack" title={meta?.label ?? "Yönetim"}>
        <EmptyState
          message="Okul müdürünüz bu sayfanın yetkisini size vermemiş ya da geri almış. Gerekirse müdürünüzle görüşün."
          title="Bu sayfa için yetkiniz yok"
        />
      </PageSheet>
    );
  }
  return <>{children}</>;
}

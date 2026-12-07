import { useQuery } from "@tanstack/react-query";
import { CreditCard, ReceiptText } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { EmptyState } from "@/shared/ui/EmptyState";
import { colors } from "@/shared/theme/colors";
import { themed } from "@/shared/theme/dynamic";
import { formatDate } from "@/shared/utils/labels";

function money(value?: number) {
  return `${Math.round(value ?? 0).toLocaleString("tr-TR")} TL`;
}

/** `standalone`: kart kendi sayfasında tek başına duruyorsa veri yokken açıklama gösterir; özet ekranında gizlenir. */
export function GuardianBillingCard({ studentId, standalone = false }: { studentId: string; standalone?: boolean }) {
  const billingQ = useQuery({
    queryKey: queryKeys.guardianBilling(studentId),
    queryFn: () => api.guardianBilling(studentId),
    enabled: Boolean(studentId)
  });

  if (billingQ.isError) {
    return standalone ? <EmptyState message="Bu öğrenci için okul henüz bir ödeme planı tanımlamamış." title="Ödeme planı yok" /> : null;
  }
  const summary = billingQ.data;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.iconWrap}>
          <CreditCard color={colors.success} size={18} strokeWidth={2.4} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.title}>Tahsilat özeti</Text>
          <Text style={styles.subtitle}>{billingQ.isLoading ? "Yükleniyor" : `${summary?.upcomingInstallments.length ?? 0} bekleyen taksit`}</Text>
        </View>
        <Text style={styles.amount}>{billingQ.isLoading ? "..." : money(summary?.outstandingAmount)}</Text>
      </View>

      {(standalone ? summary?.overdueInstallments ?? [] : (summary?.overdueInstallments ?? []).slice(0, 2)).map((item) => (
        <View key={item.id} style={styles.row}>
          <ReceiptText color={colors.danger} size={14} strokeWidth={2.3} />
          <View style={styles.rowCopy}>
            <Text style={styles.rowTitle}>Gecikmiş taksit</Text>
            <Text style={styles.rowMeta}>Vade: {formatDate(item.dueDate)}</Text>
          </View>
          <Text style={styles.rowAmount}>{money(item.remainingAmount)}</Text>
        </View>
      ))}

      {(standalone ? summary?.upcomingInstallments ?? [] : (summary?.upcomingInstallments ?? []).slice(0, 3)).map((item) => (
        <View key={item.id} style={styles.row}>
          <ReceiptText color={colors.accent} size={14} strokeWidth={2.3} />
          <View style={styles.rowCopy}>
            <Text style={styles.rowTitle}>{item.planName ?? "Ödeme planı"}</Text>
            <Text style={styles.rowMeta}>Vade: {formatDate(item.dueDate)}</Text>
          </View>
          <Text style={styles.rowAmount}>{money(item.remainingAmount)}</Text>
        </View>
      ))}

      {summary?.paymentHistory?.[0] ? (
        <Text style={styles.history}>Son ödeme: {money(summary.paymentHistory[0].amount)} · {formatDate(summary.paymentHistory[0].paidAt)}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10
  },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: themed("#ecfdf5", "rgba(16, 185, 129, 0.14)"),
    alignItems: "center",
    justifyContent: "center"
  },
  copy: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: "600", color: colors.text },
  subtitle: { fontSize: 12, color: colors.textMuted },
  amount: { fontSize: 15, fontWeight: "700", color: colors.success },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowCopy: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 13, fontWeight: "600", color: colors.text },
  rowMeta: { fontSize: 11, color: colors.textMuted },
  rowAmount: { fontSize: 12, fontWeight: "700", color: colors.text },
  history: { fontSize: 12, color: colors.textMuted, lineHeight: 17 }
});

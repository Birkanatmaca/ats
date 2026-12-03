import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, ChevronRight, Search, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Alert } from "@/shared/ui/alert";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { Payment, PaymentInstallment, PaymentMethod } from "@/shared/api/types";
import { accents, colors, radius } from "@/shared/theme/colors";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SheetStats } from "@/shared/ui/SheetStats";
import { formatDate } from "@/shared/utils/labels";

type Filter = "open" | "overdue" | "paid" | "all";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "open", label: "Bekleyen" },
  { key: "overdue", label: "Geciken" },
  { key: "paid", label: "Ödenen" },
  { key: "all", label: "Tümü" }
];

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Nakit" },
  { value: "bank_transfer", label: "Havale / EFT" },
  { value: "card", label: "Kart" },
  { value: "other", label: "Diğer" }
];

const STATUS: Record<PaymentInstallment["status"], { label: string; accent: keyof typeof accents }> = {
  pending: { label: "Bekliyor", accent: "blue" },
  partial: { label: "Kısmi ödendi", accent: "amber" },
  overdue: { label: "Gecikti", accent: "orange" },
  paid: { label: "Ödendi", accent: "green" },
  cancelled: { label: "İptal", accent: "violet" }
};

function money(value: number) {
  return `${Math.round(value).toLocaleString("tr-TR")} TL`;
}

function matches(item: PaymentInstallment, filter: Filter) {
  if (filter === "all") return true;
  if (filter === "overdue") return item.status === "overdue";
  if (filter === "paid") return item.status === "paid";
  return item.status === "pending" || item.status === "partial" || item.status === "overdue";
}

/**
 * Müdür tahsilat ekranı: okulun tüm taksitleri, gecikenler ve ödeme alma.
 * Ödeme planı oluşturma öğrenci kartındadır (Öğrenciler › öğrenci › Tahsilat).
 */
export function PrincipalBillingScreen() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>("open");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const dashboardQ = useQuery({ queryKey: queryKeys.billingDashboard, queryFn: () => api.billingDashboard() });
  const listQ = useQuery({ queryKey: queryKeys.billingInstallments(), queryFn: () => api.billingInstallments() });

  const installments = useMemo(
    () => [...(listQ.data ?? [])].sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [listQ.data]
  );
  const visible = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr");
    return installments.filter((item) => {
      if (!matches(item, filter)) return false;
      if (!q) return true;
      return `${item.studentName ?? ""} ${item.className ?? ""} ${item.planName ?? ""}`.toLocaleLowerCase("tr").includes(q);
    });
  }, [installments, filter, search]);

  const openItem = installments.find((item) => item.id === openId) ?? null;
  const dashboard = dashboardQ.data;

  function refreshAll() {
    void dashboardQ.refetch();
    void listQ.refetch();
  }

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ["billing.installments"] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.billingDashboard });
    void queryClient.invalidateQueries({ queryKey: queryKeys.billingOverdueReport });
  }

  return (
    <>
      <PageSheet
        header={
          <SheetStats
            items={[
              { label: "Tahsil edilen", value: dashboard ? money(dashboard.collectedAmount) : "…" },
              { label: "Bekleyen", value: dashboard ? money(dashboard.outstandingAmount) : "…" },
              { label: "Geciken", value: dashboard ? money(dashboard.overdueAmount) : "…", alert: (dashboard?.overdueCount ?? 0) > 0 }
            ]}
          />
        }
        layout="stack"
        refreshing={listQ.isRefetching || dashboardQ.isRefetching}
        subtitle={dashboard ? `${dashboard.activePlanCount} aktif ödeme planı · ${dashboard.overdueCount} geciken taksit` : undefined}
        title="Tahsilat"
        onRefresh={refreshAll}
      >
        <View style={styles.searchWrap}>
          <Search color={colors.textMuted} size={18} strokeWidth={2} />
          <TextInput
            accessibilityLabel="Öğrenci, sınıf ya da plan ara"
            autoCorrect={false}
            onChangeText={setSearch}
            placeholder="Öğrenci, sınıf ya da plan ara"
            placeholderTextColor={colors.textMuted}
            returnKeyType="search"
            style={styles.searchInput}
            value={search}
          />
          {search ? (
            <Pressable accessibilityLabel="Aramayı temizle" accessibilityRole="button" hitSlop={10} onPress={() => setSearch("")}>
              <X color={colors.textMuted} size={18} strokeWidth={2} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.filterRow}>
          {FILTERS.map((item) => {
            const active = filter === item.key;
            const count = installments.filter((entry) => matches(entry, item.key)).length;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(item.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {item.label} · {count}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {listQ.isLoading ? (
          <LoadingBlock />
        ) : listQ.isError ? (
          <ErrorState message={listQ.error.message} onRetry={() => void listQ.refetch()} />
        ) : visible.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{installments.length === 0 ? "Henüz taksit yok" : "Bu filtrede taksit yok"}</Text>
            <Text style={styles.emptyText}>
              {installments.length === 0
                ? "Ödeme planı oluşturmak için Öğrenciler sayfasından bir öğrenciyi açıp Tahsilat bölümünü kullanın."
                : "Aramayı ya da filtreyi değiştirin."}
            </Text>
          </View>
        ) : (
          visible.map((item) => {
            const tone = accents[STATUS[item.status].accent];
            const payable = item.status !== "paid" && item.status !== "cancelled";
            return (
              <Pressable
                key={item.id}
                accessibilityHint={payable ? "Ödeme almak için dokunun" : "Ödeme kayıtlarını görmek için dokunun"}
                accessibilityLabel={`${item.studentName ?? "Öğrenci"}, ${money(item.remainingAmount)} kalan, ${STATUS[item.status].label}`}
                accessibilityRole="button"
                onPress={() => setOpenId(item.id)}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              >
                <View style={styles.cardTop}>
                  <View style={styles.cardCopy}>
                    <Text numberOfLines={1} style={styles.cardTitle}>
                      {item.studentName ?? "Öğrenci"}
                      {item.className ? <Text style={styles.cardClass}> · {item.className}</Text> : null}
                    </Text>
                    <Text numberOfLines={1} style={styles.cardMeta}>
                      {item.planName ?? "Ödeme planı"} · Vade {formatDate(item.dueDate)}
                    </Text>
                  </View>
                  <ChevronRight color={colors.textMuted} size={18} strokeWidth={2} />
                </View>
                <View style={styles.cardBottom}>
                  <View style={[styles.pill, { backgroundColor: tone.bg }]}>
                    <View style={[styles.pillDot, { backgroundColor: tone.fg }]} />
                    <Text style={[styles.pillText, { color: tone.fg }]}>{STATUS[item.status].label}</Text>
                  </View>
                  <Text style={styles.amount}>
                    {item.status === "paid" ? money(item.amount) : money(item.remainingAmount)}
                    {item.paidAmount > 0 && item.status !== "paid" ? <Text style={styles.amountOf}> / {money(item.amount)}</Text> : null}
                  </Text>
                </View>
              </Pressable>
            );
          })
        )}
      </PageSheet>

      <PaymentSheet installment={openItem} onChanged={invalidate} onClose={() => setOpenId(null)} />
    </>
  );
}

/** Bir taksit için ödeme alma ve alınmış ödemeleri iptal etme. */
function PaymentSheet({
  installment,
  onClose,
  onChanged
}: {
  installment: PaymentInstallment | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  // Kapanış animasyonu sürerken içerik kaybolmasın.
  const [shown, setShown] = useState<PaymentInstallment | null>(installment);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const installmentId = installment?.id ?? null;
  useEffect(() => {
    if (!installment) return;
    setShown(installment);
  }, [installment]);
  useEffect(() => {
    if (!installment) return;
    setAmount(String(Math.round(installment.remainingAmount * 100) / 100).replace(".", ","));
    setMethod("cash");
    setNote("");
    setError(null);
    // Yalnızca başka bir taksit açılınca sıfırla.
  }, [installmentId]);

  const payMut = useMutation({
    mutationFn: (payload: { id: string; amount: number }) =>
      api.createBillingPayment(payload.id, { amount: payload.amount, method, note: note.trim() || undefined }),
    onSuccess: () => {
      onChanged();
      onClose();
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Ödeme kaydedilemedi.")
  });

  const voidMut = useMutation({
    mutationFn: (paymentId: string) => api.voidBillingPayment(paymentId),
    onSuccess: onChanged,
    onError: (err) => Alert.alert("İptal edilemedi", err instanceof Error ? err.message : "Ödeme iptal edilemedi.")
  });

  const item = shown;
  const payable = item ? item.status !== "paid" && item.status !== "cancelled" : false;
  const value = Number(amount.replace(/\./g, "").replace(",", "."));
  const valid = Number.isFinite(value) && value > 0 && (!item || value <= item.remainingAmount + 0.001);
  const payments = (item?.payments ?? []).filter((payment) => !payment.void);

  function submit() {
    if (!item) return;
    if (!valid) return setError(`Tutar 0'dan büyük ve en fazla ${money(item.remainingAmount)} olmalı.`);
    setError(null);
    payMut.mutate({ id: item.id, amount: value });
  }

  function confirmVoid(payment: Payment) {
    Alert.alert("Ödeme iptal edilsin mi?", `${money(payment.amount)} tutarındaki ödeme kaydı iptal edilecek ve taksit yeniden açılacak.`, [
      { text: "Vazgeç", style: "cancel" },
      { text: "İptal et", style: "destructive", onPress: () => voidMut.mutate(payment.id) }
    ]);
  }

  return (
    <BottomSheet
      avoidKeyboard
      footer={
        payable ? (
          <View style={styles.footerRow}>
            <Pressable disabled={payMut.isPending} onPress={onClose} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
              <Text style={styles.secondaryBtnText}>Vazgeç</Text>
            </Pressable>
            <Pressable
              disabled={payMut.isPending}
              onPress={submit}
              style={({ pressed }) => [styles.primaryBtn, (pressed || payMut.isPending) && styles.pressed]}
            >
              {payMut.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Ödemeyi kaydet</Text>}
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={onClose} style={({ pressed }) => [styles.primaryBtn, styles.primaryBtnFull, pressed && styles.pressed]}>
            <Text style={styles.primaryBtnText}>Kapat</Text>
          </Pressable>
        )
      }
      headerAccessory={
        <View style={styles.sheetIcon}>
          <Banknote color={accents.green.fg} size={22} strokeWidth={2.1} />
        </View>
      }
      subtitle={item ? `${item.planName ?? "Ödeme planı"} · Vade ${formatDate(item.dueDate)}` : undefined}
      title={item?.studentName ?? "Taksit"}
      visible={Boolean(installment)}
      onClose={onClose}
    >
      <ScrollView bounces={false} contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {item ? (
          <View style={styles.summary}>
            <SummaryCell label="Taksit" value={money(item.amount)} />
            <SummaryCell label="Ödenen" value={money(item.paidAmount)} />
            <SummaryCell label="Kalan" strong value={money(item.remainingAmount)} />
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {payable ? (
          <>
            <View style={styles.field}>
              <Text style={styles.label}>Alınan tutar (TL)</Text>
              <TextInput
                accessibilityLabel="Alınan tutar"
                keyboardType="decimal-pad"
                onChangeText={(text) => {
                  setAmount(text);
                  setError(null);
                }}
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, styles.inputAmount, amount.length > 0 && !valid && styles.inputError]}
                value={amount}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Ödeme yöntemi</Text>
              <View style={styles.methodGrid}>
                {METHODS.map((option) => {
                  const active = method === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => setMethod(option.value)}
                      style={[styles.method, active && styles.methodActive]}
                    >
                      <Text style={[styles.methodText, active && styles.methodTextActive]}>{option.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Not (isteğe bağlı)</Text>
              <TextInput
                accessibilityLabel="Not"
                maxLength={200}
                onChangeText={setNote}
                placeholder="Ör. Makbuz no, ödeyen kişi"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                value={note}
              />
            </View>
          </>
        ) : null}

        {payments.length > 0 ? (
          <View style={styles.field}>
            <Text style={styles.label}>Alınan ödemeler</Text>
            <View style={styles.payments}>
              {payments.map((payment, index) => (
                <View key={payment.id} style={[styles.paymentRow, index > 0 && styles.paymentDivider]}>
                  <View style={styles.cardCopy}>
                    <Text style={styles.paymentAmount}>{money(payment.amount)}</Text>
                    <Text numberOfLines={1} style={styles.cardMeta}>
                      {METHODS.find((option) => option.value === payment.method)?.label ?? payment.method} · {formatDate(payment.paidAt)}
                      {payment.note ? ` · ${payment.note}` : ""}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityLabel={`${money(payment.amount)} ödemeyi iptal et`}
                    accessibilityRole="button"
                    disabled={voidMut.isPending}
                    hitSlop={6}
                    onPress={() => confirmVoid(payment)}
                    style={({ pressed }) => [styles.voidBtn, (pressed || voidMut.isPending) && styles.pressed]}
                  >
                    <Text style={styles.voidText}>İptal et</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </BottomSheet>
  );
}

function SummaryCell({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.summaryCell}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.summaryValue, strong && styles.summaryValueStrong]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 10 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 38,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  chipTextActive: { color: colors.primaryText },

  card: {
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  cardCopy: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: { fontSize: 15.5, fontWeight: "600", color: colors.text },
  cardClass: { fontWeight: "500", color: colors.textMuted },
  cardMeta: { fontSize: 12.5, color: colors.textMuted },
  cardBottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, minHeight: 28, borderRadius: radius.pill },
  pillDot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontSize: 12.5, fontWeight: "600" },
  amount: { fontSize: 16, fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"] },
  amountOf: { fontSize: 12.5, fontWeight: "500", color: colors.textMuted },

  empty: {
    alignItems: "center",
    gap: 6,
    paddingVertical: 28,
    paddingHorizontal: 24,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  emptyTitle: { fontSize: 16, fontWeight: "600", color: colors.text, textAlign: "center" },
  emptyText: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted, textAlign: "center" },

  sheetIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: accents.green.bg },
  sheetBody: { paddingHorizontal: 20, paddingBottom: 12, gap: 16 },
  summary: { flexDirection: "row", borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  summaryCell: { flex: 1, minWidth: 0, alignItems: "center", gap: 2, paddingVertical: 12, paddingHorizontal: 6 },
  summaryLabel: { fontSize: 12, fontWeight: "500", color: colors.textMuted },
  summaryValue: { fontSize: 15, fontWeight: "600", color: colors.textSecondary },
  summaryValueStrong: { fontSize: 17, fontWeight: "700", color: colors.text },
  errorCard: { backgroundColor: colors.dangerSoft, borderRadius: 12, padding: 12 },
  errorText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
  field: { gap: 8 },
  label: { fontSize: 12, fontWeight: "600", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.4 },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.background
  },
  inputAmount: { fontSize: 20, fontWeight: "700" },
  inputError: { borderColor: colors.danger },
  methodGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  method: {
    flexGrow: 1,
    flexBasis: "46%",
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background
  },
  methodActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  methodText: { fontSize: 13.5, fontWeight: "600", color: colors.textSecondary },
  methodTextActive: { color: colors.primaryText },
  payments: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  paymentRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  paymentDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  paymentAmount: { fontSize: 15, fontWeight: "600", color: colors.text },
  voidBtn: { minHeight: 36, justifyContent: "center", paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.dangerSoft },
  voidText: { fontSize: 12.5, fontWeight: "600", color: colors.danger },
  footerRow: { flexDirection: "row", gap: 10 },
  secondaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background
  },
  secondaryBtnText: { fontSize: 14, fontWeight: "600", color: colors.text },
  primaryBtn: { flex: 1.4, minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
  primaryBtnFull: { flex: 0 },
  primaryBtnText: { fontSize: 14, fontWeight: "600", color: "#fff" }
});

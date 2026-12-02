import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bus, Plus, TriangleAlert, UserRound } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { usePrincipalRoster } from "@/features/principal/usePrincipalRoster";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import { accents, colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SheetStats } from "@/shared/ui/SheetStats";

function directionLabel(value: string) {
  if (value === "evening") return "Akşam";
  if (value === "both") return "Sabah/Akşam";
  return "Sabah";
}

export function PrincipalServicesScreen() {
  const queryClient = useQueryClient();
  const routesQ = useQuery({ queryKey: queryKeys.serviceRoutes, queryFn: () => api.serviceRoutes() });
  const vehiclesQ = useQuery({ queryKey: queryKeys.serviceVehicles, queryFn: () => api.serviceVehicles() });
  const staffQ = useQuery({ queryKey: queryKeys.serviceStaff, queryFn: () => api.serviceStaff() });
  const rosterQ = usePrincipalRoster();

  const [plate, setPlate] = useState("34 OTS 202");
  const [capacity, setCapacity] = useState("12");
  const [staffName, setStaffName] = useState("Yeni Şoför");
  const [staffPhone, setStaffPhone] = useState("+90 555 000 0000");
  const [routeName, setRouteName] = useState("Yeni Sabah Rotası");
  const [error, setError] = useState<string | null>(null);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.serviceRoutes });
    void queryClient.invalidateQueries({ queryKey: queryKeys.serviceVehicles });
    void queryClient.invalidateQueries({ queryKey: queryKeys.serviceStaff });
  };

  const createVehicleMut = useMutation({
    mutationFn: () => {
      const parsedCapacity = Number.parseInt(capacity, 10);
      if (!plate.trim() || !Number.isFinite(parsedCapacity) || parsedCapacity <= 0) throw new Error("Plaka ve kapasite zorunludur.");
      return api.createServiceVehicle({ plate: plate.trim(), capacity: parsedCapacity });
    },
    onSuccess: invalidate
  });

  const createStaffMut = useMutation({
    mutationFn: () => {
      if (!staffName.trim()) throw new Error("Personel adı zorunludur.");
      return api.createServiceStaff({ fullName: staffName.trim(), phone: staffPhone.trim(), role: "driver" });
    },
    onSuccess: invalidate
  });

  const createRouteMut = useMutation({
    mutationFn: () => {
      if (!routeName.trim()) throw new Error("Rota adı zorunludur.");
      const vehicle = vehiclesQ.data?.[0];
      const driver = staffQ.data?.find((item) => item.role === "driver");
      return api.createServiceRoute({
        name: routeName.trim(),
        direction: "morning",
        vehicleId: vehicle?.id,
        driverId: driver?.id,
        stops: [
          { name: "Birinci Durak", plannedTime: "07:30" },
          { name: "Okul Kapısı", plannedTime: "08:05" }
        ]
      });
    },
    onSuccess: invalidate
  });

  const assignMut = useMutation({
    mutationFn: () => {
      const student = rosterQ.data?.students?.[0];
      const route = routesQ.data?.[0];
      if (!student || !route) throw new Error("Atama için öğrenci ve rota gerekir.");
      return api.assignServiceStudent({
        studentId: student.id,
        routeId: route.id,
        stopId: route.stops[0]?.id,
        direction: route.direction === "evening" ? "evening" : "morning"
      });
    },
    onSuccess: invalidate
  });

  const routes = routesQ.data ?? [];
  const vehicles = vehiclesQ.data ?? [];
  const staff = staffQ.data ?? [];
  const assignedCount = routes.reduce((sum, route) => sum + route.assignments.length, 0);
  const warningCount = routes.filter((route) => route.capacityWarning).length;
  const loading = routesQ.isLoading || vehiclesQ.isLoading || staffQ.isLoading;
  const firstStudentName = useMemo(() => {
    const student = rosterQ.data?.students?.[0];
    return student ? `${student.firstName} ${student.lastName}` : "Öğrenci yok";
  }, [rosterQ.data?.students]);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "İşlem tamamlanamadı.");
    }
  }

  return (
    <PageSheet
      header={
        <SheetStats
          items={[
            { label: "Rota", value: routes.length },
            { label: "Araç", value: vehicles.length },
            { label: "Atama", value: assignedCount },
            { label: "Uyarı", value: warningCount, alert: warningCount > 0 }
          ]}
        />
      }
      layout="stack"
      refreshing={routesQ.isRefetching || vehiclesQ.isRefetching || staffQ.isRefetching}
      subtitle="Rota, araç ve atamalar"
      title="Servis"
      onRefresh={() => {
        void routesQ.refetch();
        void vehiclesQ.refetch();
        void staffQ.refetch();
      }}
    >
      {error ? <ErrorState message={error} onRetry={() => setError(null)} /> : null}
      {loading ? <LoadingBlock /> : null}

      <Text accessibilityRole="header" style={styles.sectionTitle}>
        Rotalar
      </Text>
      {!loading && routes.length === 0 ? <Text style={styles.emptyText}>Henüz rota oluşturulmamış.</Text> : null}
      {routes.map((route) => (
        <View key={route.id} style={styles.card}>
          <View style={styles.row}>
            <View style={styles.iconWrap}>
              <Bus color={accents.blue.fg} size={19} strokeWidth={2.1} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.title}>{route.name}</Text>
              <Text style={styles.meta}>
                {directionLabel(route.direction)} · {route.vehiclePlate || "Araç yok"} · {route.driverName || "Şoför yok"}
              </Text>
            </View>
            <Text accessibilityLabel={`${route.assignments.length} atama`} style={styles.count}>
              {route.assignments.length}
            </Text>
          </View>
          {route.capacityWarning ? (
            <View style={styles.warningRow}>
              <TriangleAlert color={colors.danger} size={15} strokeWidth={2.2} />
              <Text style={styles.warningText}>{route.capacityWarning}</Text>
            </View>
          ) : null}
          {route.stops.slice(0, 3).map((stop) => (
            <View key={stop.id} style={styles.stopRow}>
              <Text style={styles.stopTime}>{stop.plannedTime}</Text>
              <Text style={styles.stopName}>{stop.name}</Text>
            </View>
          ))}
        </View>
      ))}

      <Text accessibilityRole="header" style={[styles.sectionTitle, styles.sectionGap]}>
        Hızlı servis kurulumu
      </Text>
      <View style={styles.card}>
        <Text style={styles.formTitle}>Araç</Text>
        <Field label="Araç plakası" onChangeText={setPlate} value={plate} />
        <Field keyboardType="numeric" label="Kapasite" onChangeText={setCapacity} value={capacity} />
        <ActionButton loading={createVehicleMut.isPending} onPress={() => run(() => createVehicleMut.mutateAsync())} title="Araç ekle" />
      </View>

      <View style={styles.card}>
        <Text style={styles.formTitle}>Şoför</Text>
        <Field label="Şoför adı" onChangeText={setStaffName} value={staffName} />
        <Field label="Telefon" onChangeText={setStaffPhone} value={staffPhone} />
        <ActionButton loading={createStaffMut.isPending} onPress={() => run(() => createStaffMut.mutateAsync())} title="Şoför ekle" />
      </View>

      <View style={styles.card}>
        <Text style={styles.formTitle}>Rota ve atama</Text>
        <Field label="Rota adı" onChangeText={setRouteName} value={routeName} />
        <ActionButton loading={createRouteMut.isPending} onPress={() => run(() => createRouteMut.mutateAsync())} title="Rota oluştur" />
        <View style={styles.assignHint}>
          <UserRound color={colors.textMuted} size={16} strokeWidth={2.1} />
          <Text style={styles.assignText}>Atama hedefi: {firstStudentName}</Text>
        </View>
        <ActionButton loading={assignMut.isPending} onPress={() => run(() => assignMut.mutateAsync())} title="İlk öğrenciye rota ata" />
      </View>
    </PageSheet>
  );
}

function Field({
  label,
  value,
  onChangeText,
  keyboardType
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: "default" | "numeric";
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        keyboardType={keyboardType}
        onChangeText={onChangeText}
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={value}
      />
    </View>
  );
}

function ActionButton({ title, loading, onPress }: { title: string; loading?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityLabel={title}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(loading), busy: Boolean(loading) }}
      disabled={loading}
      onPress={onPress}
      style={({ pressed }) => [styles.actionBtn, loading && styles.actionBtnDisabled, pressed && styles.pressed]}
    >
      {loading ? <ActivityIndicator color="#fff" /> : <Plus color="#fff" size={18} strokeWidth={2.3} />}
      {!loading ? <Text style={styles.actionBtnText}>{title}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    paddingHorizontal: 4
  },
  sectionGap: { marginTop: 8 },
  emptyText: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted, paddingHorizontal: 4 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: accents.blue.bg
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: colors.text },
  meta: { fontSize: 12.5, color: colors.textMuted },
  count: { fontSize: 17, fontWeight: "700", color: colors.accent },
  warningRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  warningText: { flex: 1, fontSize: 12.5, fontWeight: "600", color: colors.danger },
  stopRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  stopTime: { width: 46, fontSize: 12.5, fontWeight: "700", color: colors.primaryText },
  stopName: { flex: 1, fontSize: 13.5, color: colors.text },
  formTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  field: { gap: 6 },
  fieldLabel: { fontSize: 12.5, fontWeight: "600", color: colors.textMuted },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    backgroundColor: colors.surfaceAlt,
    fontSize: 14.5,
    color: colors.text
  },
  actionBtn: {
    minHeight: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14
  },
  actionBtnDisabled: { opacity: 0.6 },
  actionBtnText: { color: "#ffffff", fontWeight: "600", fontSize: 14.5 },
  assignHint: { flexDirection: "row", alignItems: "center", gap: 8 },
  assignText: { flex: 1, fontSize: 12.5, color: colors.textMuted }
});

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "@/shared/api/client";
import type { ServiceAssignment, ServiceRoute } from "@/shared/api/types";
import { colors } from "@/shared/theme/colors";
import type { DriverStudentEventType } from "./driverApi";

type Props = {
  route?: ServiceRoute;
  /** Aktif sefer varsa öğrenci işlemleri (Bindi / İndi / Gelmedi) gösterilir. */
  tripId?: string;
  highlight: boolean;
};

const actions: { type: DriverStudentEventType; label: string; color: string }[] = [
  { type: "student_boarded", label: "Bindi", color: colors.success },
  { type: "student_left", label: "İndi", color: colors.accent },
  { type: "student_absent", label: "Gelmedi", color: colors.danger }
];

const statusLabels: Record<DriverStudentEventType, string> = {
  student_boarded: "Bindi",
  student_left: "İndi",
  student_absent: "Gelmedi"
};

/** Rotanın tüm duraklarını ve sefer sırasında durak bazlı öğrenci listesini gösterir. */
export function DriverStopList({ route, tripId, highlight }: Props) {
  // Seferdeki son işaretlemeler; sefer değişince sıfırlanır.
  const [marks, setMarks] = useState<{ tripId?: string; byStudent: Record<string, DriverStudentEventType> }>({ byStudent: {} });
  const [error, setError] = useState<string | null>(null);
  const currentMarks = marks.tripId === tripId ? marks.byStudent : {};

  const eventMut = useMutation({
    mutationFn: (input: { studentId: string; stopId?: string; eventType: DriverStudentEventType }) =>
      api.createDriverTripEvent(tripId as string, input),
    onSuccess: (_event, input) => {
      setError(null);
      setMarks((prev) => ({
        tripId,
        byStudent: { ...(prev.tripId === tripId ? prev.byStudent : {}), [input.studentId]: input.eventType }
      }));
    },
    onError: () => setError("İşlem kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.")
  });

  if (!route) return null;
  const assignments = (route.assignments ?? []).filter((item) => item.status === "active");
  const stops = [...(route.stops ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const stopIds = new Set(stops.map((stop) => stop.id));
  const unassigned = assignments.filter((item) => !item.stopId || !stopIds.has(item.stopId));

  function renderStudent(item: ServiceAssignment) {
    const mark = currentMarks[item.studentId];
    const pending = eventMut.isPending && eventMut.variables?.studentId === item.studentId;
    return (
      <View key={item.id} style={styles.studentRow}>
        <View style={styles.studentCopy}>
          <Text style={styles.studentName}>{item.studentName ?? "Öğrenci"}</Text>
          <Text style={styles.studentMeta}>
            {[item.className, mark ? statusLabels[mark] : null].filter(Boolean).join(" · ") || "İşaretlenmedi"}
          </Text>
        </View>
        {pending ? <ActivityIndicator color="#fff" /> : null}
        <View style={styles.studentActions}>
          {actions.map((action) => (
            <Pressable
              key={action.type}
              accessibilityRole="button"
              accessibilityLabel={`${item.studentName ?? "Öğrenci"}: ${action.label}`}
              disabled={eventMut.isPending}
              onPress={() => eventMut.mutate({ studentId: item.studentId, stopId: item.stopId || undefined, eventType: action.type })}
              style={({ pressed }) => [
                styles.studentAction,
                mark === action.type && { backgroundColor: action.color },
                pressed && styles.studentActionPressed,
                eventMut.isPending && styles.studentActionDisabled
              ]}
            >
              <Text style={styles.studentActionText}>{action.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {tripId && error ? <Text style={styles.error}>{error}</Text> : null}
      {stops.map((stop, index) => {
        const students = assignments.filter((item) => item.stopId === stop.id);
        return (
          <View key={stop.id} style={styles.stopBlock}>
            <View style={styles.stopRow}>
              <View style={[styles.stopIndex, highlight && styles.stopIndexActive]}>
                <Text style={styles.stopIndexText}>{index + 1}</Text>
              </View>
              <View style={styles.stopCopy}>
                <Text style={styles.stopName}>{stop.name}</Text>
                <Text style={styles.stopTime}>
                  {stop.plannedTime}
                  {students.length > 0 ? ` · ${students.length} öğrenci` : ""}
                </Text>
              </View>
            </View>
            {tripId ? students.map(renderStudent) : null}
          </View>
        );
      })}
      {tripId && unassigned.length > 0 ? (
        <View style={styles.stopBlock}>
          <Text style={styles.groupTitle}>Durağı belirtilmemiş öğrenciler</Text>
          {unassigned.map(renderStudent)}
        </View>
      ) : null}
      {tripId && assignments.length === 0 ? <Text style={styles.empty}>Bu rotaya atanmış öğrenci yok.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 0 },
  error: { color: colors.danger, fontSize: 12, fontWeight: "600", paddingBottom: 6 },
  stopBlock: { gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.08)", marginTop: 10 },
  stopRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  stopIndex: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.12)" },
  stopIndexActive: { backgroundColor: colors.accent },
  stopIndexText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  stopCopy: { flex: 1, gap: 2 },
  stopName: { color: "#fff", fontSize: 13, fontWeight: "600" },
  stopTime: { color: "rgba(255,255,255,0.72)", fontSize: 12, fontWeight: "600" },
  groupTitle: { color: "rgba(255,255,255,0.72)", fontSize: 12, fontWeight: "700" },
  studentRow: { gap: 8, marginLeft: 36, padding: 10, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.06)" },
  studentCopy: { gap: 2 },
  studentName: { color: "#fff", fontSize: 13, fontWeight: "700" },
  studentMeta: { color: "rgba(255,255,255,0.65)", fontSize: 11, fontWeight: "600" },
  studentActions: { flexDirection: "row", gap: 8 },
  studentAction: {
    flex: 1,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.14)"
  },
  studentActionPressed: { opacity: 0.7 },
  studentActionDisabled: { opacity: 0.6 },
  studentActionText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  empty: { color: "rgba(255,255,255,0.65)", fontSize: 12, fontWeight: "600", paddingTop: 10 }
});

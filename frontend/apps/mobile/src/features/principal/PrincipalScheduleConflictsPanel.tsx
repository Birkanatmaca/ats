import { AlertTriangle, CheckCircle2 } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import type { ScheduleConflictsResult } from "@/shared/api/types";
import { colors } from "@/shared/theme/colors";
import { themed } from "@/shared/theme/dynamic";

export function PrincipalScheduleConflictsPanel({ result }: { result: ScheduleConflictsResult | null }) {
  if (!result) return null;

  const hard = result.conflicts.filter((item) => item.severity === "hard");
  const soft = result.conflicts.filter((item) => item.severity === "soft");

  return (
    <View style={[styles.card, result.valid ? styles.cardOk : styles.cardBad]}>
      <View style={styles.head}>
        {result.valid ? (
          <CheckCircle2 color={themed("#15803d", "#86efac")} size={18} strokeWidth={2.2} />
        ) : (
          <AlertTriangle color={themed("#b91c1c", "#fca5a5")} size={18} strokeWidth={2.2} />
        )}
        <Text style={styles.title}>{result.valid ? "Çakışma yok" : "Çakışma paneli"}</Text>
        <Text style={styles.meta}>
          {hard.length} sert · {soft.length} uyarı
        </Text>
      </View>

      {(result.conflicts.length > 0 ? result.conflicts : [...result.hardConflicts.map((m) => ({ severity: "hard" as const, type: "legacy", message: m })), ...result.softWarnings.map((m) => ({ severity: "soft" as const, type: "legacy", message: m }))]).slice(0, 8).map((item) => (
        <View
          key={`${item.severity}-${item.type}-${item.message}`}
          style={[styles.row, item.severity === "hard" ? styles.rowHard : styles.rowSoft]}
        >
          <Text style={styles.rowType}>{conflictTypeLabel(item.type)}</Text>
          <Text style={styles.rowMessage}>{item.message}</Text>
        </View>
      ))}
    </View>
  );
}

function conflictTypeLabel(type: string) {
  switch (type) {
    case "teacher":
      return "Öğretmen";
    case "class":
      return "Sınıf";
    case "room":
      return "Derslik";
    case "requirement":
      return "İhtiyaç";
    case "teacher_availability":
      return "Müsaitlik";
    default:
      return "Uyarı";
  }
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, padding: 12, gap: 8, borderWidth: 1, marginBottom: 10 },
  cardOk: { backgroundColor: themed("#ecfdf5", "rgba(16, 185, 129, 0.14)"), borderColor: themed("#bbf7d0", "rgba(16, 185, 129, 0.4)") },
  cardBad: { backgroundColor: themed("#fef2f2", "rgba(239, 68, 68, 0.14)"), borderColor: themed("#fecaca", "rgba(239, 68, 68, 0.4)") },
  head: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  title: { fontSize: 14, fontWeight: "600", color: colors.text, flex: 1 },
  meta: { fontSize: 11, fontWeight: "600", color: colors.textMuted },
  row: { borderRadius: 10, padding: 10, gap: 3 },
  rowHard: { backgroundColor: themed("#fff5f5", "rgba(239, 68, 68, 0.14)") },
  rowSoft: { backgroundColor: themed("#fffbeb", "rgba(245, 158, 11, 0.14)") },
  rowType: { fontSize: 10, fontWeight: "600", color: colors.textMuted, textTransform: "uppercase" },
  rowMessage: { fontSize: 12, color: colors.text, lineHeight: 17, fontWeight: "400" }
});

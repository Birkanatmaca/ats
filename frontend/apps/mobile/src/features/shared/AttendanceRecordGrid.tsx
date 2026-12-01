import { StyleSheet, Text, View } from "react-native";
import type { GuardianAttendanceRecord } from "@/shared/api/types";
import { colors, radius } from "@/shared/theme/colors";
import { useResponsiveLayout } from "@/shared/ui/useResponsiveLayout";
import { attendanceLabel } from "@/shared/utils/labels";

export function attendanceStatusTone(status: GuardianAttendanceRecord["status"]) {
  switch (status) {
    case "present":
      return { fg: colors.success, bg: colors.successSoft };
    case "absent":
      return { fg: colors.danger, bg: colors.dangerSoft };
    case "late":
      return { fg: colors.warning, bg: colors.warningSoft };
    case "excused":
      return { fg: colors.info, bg: colors.infoSoft };
    default:
      return { fg: colors.textMuted, bg: colors.surfaceAlt };
  }
}

function formatDay(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" });
}

/** Tek yoklama satırı: tarih, ders ve durum hapı. */
export function AttendanceRecordRow({ record, flat }: { record: GuardianAttendanceRecord; flat?: boolean }) {
  const tone = attendanceStatusTone(record.status);
  return (
    <View style={[styles.row, flat && styles.rowFlat]}>
      <View style={[styles.stripe, { backgroundColor: tone.fg }]} />
      <View style={styles.copy}>
        <Text numberOfLines={1} style={styles.date}>
          {formatDay(record.date)}
        </Text>
        <Text numberOfLines={1} style={styles.lesson}>
          {record.lesson}
          {record.startTime ? ` · ${record.startTime}` : ""}
        </Text>
        {record.note ? (
          <Text numberOfLines={2} style={styles.note}>
            {record.note}
          </Text>
        ) : null}
      </View>
      <View style={[styles.pill, { backgroundColor: tone.bg }]}>
        <Text style={[styles.pillText, { color: tone.fg }]}>{attendanceLabel(record.status)}</Text>
      </View>
    </View>
  );
}

/** Yoklama kayıtları: telefonda tek sütun, tablette iki-üç sütun. */
export function AttendanceRecordGrid({ records }: { records: GuardianAttendanceRecord[] }) {
  const { wideColumns, wideColumnWidth } = useResponsiveLayout(8);
  return (
    <View style={styles.grid}>
      {records.map((record) => (
        <View key={record.id} style={wideColumns > 1 ? { width: wideColumnWidth } : styles.full}>
          <AttendanceRecordRow record={record} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  full: { width: "100%" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 64,
    paddingRight: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden"
  },
  rowFlat: { backgroundColor: colors.surfaceAlt, borderRadius: radius.md },
  stripe: { width: 4, alignSelf: "stretch" },
  copy: { flex: 1, minWidth: 0, gap: 2, paddingVertical: 12 },
  date: { fontSize: 15, fontWeight: "600", color: colors.text },
  lesson: { fontSize: 13, color: colors.textSecondary, fontWeight: "400" },
  note: { fontSize: 12, color: colors.textMuted },
  pill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  pillText: { fontSize: 12, fontWeight: "600" }
});

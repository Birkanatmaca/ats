import { Award, CalendarClock, ClipboardCheck, MessageSquareText, UserRound } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import {
  dueRelativeLabel,
  formatDateTime,
  formatDueDate,
  formatScore
} from "@/features/homework/homeworkUtils";
import type { StudentHomeworkItem } from "@/shared/api/types";
import { colors, radius } from "@/shared/theme/colors";

type Props = {
  item: StudentHomeworkItem;
  /** Teslim metninin başlığı: öğrenci için "Teslimin", veli için "Teslim edilen çalışma" */
  submissionTitle?: string;
  /** Teslim bloğunu gizle (öğrenci yeniden teslim formundayken) */
  hideSubmission?: boolean;
};

/** Ödev detayının salt-okunur kısmı: açıklama, teslim, puan ve geri bildirim. */
export function HomeworkDetailContent({ item, submissionTitle = "Teslim edilen çalışma", hideSubmission }: Props) {
  const { assignment, status, submission } = item;
  const open = status === "pending" || status === "overdue";
  const graded = status === "graded" && submission;
  const hasScore = submission?.score !== undefined && submission?.score !== null;

  const check = item.check;
  const checkTone =
    check?.status === "done"
      ? { label: "Tamamlandı", fg: colors.success, bg: colors.successSoft }
      : check?.status === "partial"
        ? { label: "Yarım", fg: colors.warning, bg: colors.warningSoft }
        : { label: "Yapılmadı", fg: colors.danger, bg: colors.dangerSoft };

  return (
    <View style={styles.wrap}>
      {check ? (
        <View style={[styles.checkCard, { backgroundColor: checkTone.bg }]}>
          <View style={styles.checkHead}>
            <ClipboardCheck color={checkTone.fg} size={18} strokeWidth={2.3} />
            <Text style={styles.checkTitle}>Öğretmen kontrolü</Text>
            <View style={[styles.checkPill, { backgroundColor: checkTone.fg }]}>
              <Text style={styles.checkPillText}>{checkTone.label}</Text>
            </View>
          </View>
          {check.note ? <Text style={styles.checkNote}>{check.note}</Text> : null}
          <Text style={styles.gradeMeta}>{formatDateTime(check.checkedAt)}</Text>
        </View>
      ) : null}

      {graded ? (
        <View style={styles.gradeCard}>
          <View style={styles.gradeHead}>
            <Award color={colors.success} size={18} strokeWidth={2.4} />
            <Text style={styles.gradeTitle}>Öğretmen değerlendirmesi</Text>
          </View>
          {hasScore ? (
            <View style={styles.scoreRow}>
              <Text style={styles.scoreValue}>{formatScore(submission.score)}</Text>
              <Text style={styles.scoreMax}>/ 100</Text>
            </View>
          ) : (
            <Text style={styles.noScore}>Puan verilmedi</Text>
          )}
          {submission.feedback ? (
            <View style={styles.feedbackBox}>
              <MessageSquareText color={colors.success} size={16} strokeWidth={2.2} />
              <Text style={styles.feedbackText}>{submission.feedback}</Text>
            </View>
          ) : null}
          {submission.gradedAt ? <Text style={styles.gradeMeta}>{formatDateTime(submission.gradedAt)}</Text> : null}
        </View>
      ) : null}

      <View style={styles.metaRow}>
        <View style={styles.metaChip}>
          <CalendarClock color={status === "overdue" ? colors.danger : colors.textSecondary} size={14} strokeWidth={2.2} />
          <Text style={[styles.metaText, status === "overdue" && { color: colors.danger }]}>
            Son teslim {formatDueDate(assignment.dueDate)}
            {open ? ` · ${dueRelativeLabel(assignment.dueDate)}` : ""}
          </Text>
        </View>
        {assignment.createdByName ? (
          <View style={styles.metaChip}>
            <UserRound color={colors.textSecondary} size={14} strokeWidth={2.2} />
            <Text style={styles.metaText}>{assignment.createdByName}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Açıklama</Text>
        <Text style={styles.description}>{assignment.description?.trim() || "Öğretmen açıklama eklememiş."}</Text>
      </View>

      {submission && !hideSubmission ? (
        <View style={styles.section}>
          <View style={styles.submissionHead}>
            <Text style={styles.sectionLabel}>{submissionTitle}</Text>
            {submission.late ? (
              <View style={styles.lateTag}>
                <Text style={styles.lateTagText}>Geç teslim</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.submissionBox}>
            <Text style={styles.submissionText}>{submission.content}</Text>
          </View>
          <Text style={styles.gradeMeta}>Teslim: {formatDateTime(submission.submittedAt)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  checkCard: { gap: 8, padding: 14, borderRadius: radius.lg },
  checkHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  checkTitle: { flex: 1, fontSize: 15, fontWeight: "600", color: colors.text },
  checkPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  checkPillText: { fontSize: 12, fontWeight: "700", color: "#ffffff" },
  checkNote: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  wrap: { gap: 16 },
  gradeCard: {
    gap: 8,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.success
  },
  gradeHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  gradeTitle: { fontSize: 13, fontWeight: "600", color: colors.success, letterSpacing: 0.2 },
  scoreRow: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  scoreValue: { fontSize: 44, fontWeight: "700", color: colors.success, letterSpacing: -1 },
  scoreMax: { fontSize: 16, fontWeight: "600", color: colors.success },
  noScore: { fontSize: 15, fontWeight: "600", color: colors.textSecondary },
  feedbackBox: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surface
  },
  feedbackText: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.text, fontWeight: "400" },
  gradeMeta: { fontSize: 12, color: colors.textMuted, fontWeight: "400" },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border
  },
  metaText: { fontSize: 13, fontWeight: "500", color: colors.textSecondary },
  section: { gap: 8 },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMuted,
    letterSpacing: 0.4,
    textTransform: "uppercase"
  },
  description: { fontSize: 15, lineHeight: 22, color: colors.text },
  submissionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  submissionBox: {
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border
  },
  submissionText: { fontSize: 15, lineHeight: 22, color: colors.text },
  lateTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.dangerSoft },
  lateTagText: { fontSize: 11, fontWeight: "600", color: colors.danger }
});

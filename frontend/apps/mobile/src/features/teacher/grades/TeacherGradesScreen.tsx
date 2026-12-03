import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { ChevronRight, Pencil, Plus, Trash2 } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Alert } from "@/shared/ui/alert";
import {
  GRADE_TYPES,
  averageScore,
  formatGradeDate,
  formatGradeNumber,
  gradeTypeMeta
} from "@/features/teacher/grades/gradeTypes";
import { TeacherGradeItemSheet, type GradeItemPayload } from "@/features/teacher/grades/TeacherGradeItemSheet";
import { useGradeScope, type GradeScope } from "@/features/teacher/grades/useGradeScope";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { AcademicAssessment, AcademicAssessmentType } from "@/shared/api/types";
import { accents, colors, radius } from "@/shared/theme/colors";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { sortLessons } from "@/shared/utils/lessonSchedule";

type CourseOption = { key: string; classId: string; className: string; subjectId: string; subjectName: string };

type SheetState = { open: boolean; editing: AcademicAssessment | null; initialType?: AcademicAssessmentType };

/** Kalem yokken gösterilen hızlı başlangıç seçenekleri. */
const QUICK_START: { type: AcademicAssessmentType; label: string }[] = [
  { type: "performance", label: "Performans ödevi ver" },
  { type: "behavior", label: "Davranış notu ekle" },
  { type: "exam", label: "Sınav ekle" }
];

/**
 * Not girişi: üstte sınıf ve ders seçimi, altında o derse ait not kalemleri (sınav, performans
 * ödevi, sınıf içi davranış…). Öğretmen kalem ekler, düzenler, siler; karta dokununca öğrenci
 * notlarını girer.
 */
export function TeacherGradesScreen({ scope = "teacher" }: { scope?: GradeScope }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [selectedKey, setSelectedKey] = useState("");
  const [typeFilter, setTypeFilter] = useState<AcademicAssessmentType | "all">("all");
  const [sheet, setSheet] = useState<SheetState>({ open: false, editing: null });

  const { lessonsQ: calendarQ, studentsQ } = useGradeScope(scope);
  const assessmentsQ = useQuery({ queryKey: queryKeys.academicAssessments, queryFn: () => api.academicAssessments() });

  const courses = useMemo(() => {
    const map = new Map<string, CourseOption>();
    for (const lesson of sortLessons(calendarQ.data ?? [])) {
      const key = `${lesson.classId}:${lesson.subjectId}`;
      if (!map.has(key)) {
        map.set(key, { key, classId: lesson.classId, className: lesson.className, subjectId: lesson.subjectId, subjectName: lesson.subjectName });
      }
    }
    return [...map.values()].sort((a, b) => `${a.className} ${a.subjectName}`.localeCompare(`${b.className} ${b.subjectName}`, "tr"));
  }, [calendarQ.data]);

  useEffect(() => {
    if (!courses.some((item) => item.key === selectedKey) && courses[0]) setSelectedKey(courses[0].key);
  }, [courses, selectedKey]);

  const selected = courses.find((item) => item.key === selectedKey) ?? courses[0];
  const studentCount = useMemo(
    () => (studentsQ.data ?? []).filter((student) => student.classId === selected?.classId).length,
    [studentsQ.data, selected?.classId]
  );

  const courseItems = useMemo(
    () =>
      (assessmentsQ.data ?? [])
        .filter((item) => item.classId === selected?.classId && item.subjectId === selected?.subjectId)
        .sort((a, b) => b.assessmentDate.localeCompare(a.assessmentDate) || b.createdAt.localeCompare(a.createdAt)),
    [assessmentsQ.data, selected?.classId, selected?.subjectId]
  );
  const visibleItems = typeFilter === "all" ? courseItems : courseItems.filter((item) => item.assessmentType === typeFilter);
  // Yalnızca kullanılan türler süzgeçte görünür.
  const usedTypes = GRADE_TYPES.filter((meta) => courseItems.some((item) => item.assessmentType === meta.type));

  useEffect(() => {
    if (typeFilter !== "all" && !usedTypes.some((meta) => meta.type === typeFilter)) setTypeFilter("all");
  }, [typeFilter, usedTypes]);

  const resultQs = useQueries({
    queries: courseItems.map((item) => ({
      queryKey: queryKeys.academicAssessmentResults(item.id),
      queryFn: () => api.academicResults(item.id)
    }))
  });
  const resultsById = new Map(courseItems.map((item, index) => [item.id, resultQs[index]?.data]));

  const saveMut = useMutation({
    mutationFn: async (payload: GradeItemPayload) => {
      if (sheet.editing) return api.updateAcademicAssessment(sheet.editing.id, payload);
      if (!selected) throw new Error("Önce bir ders seçin.");
      return api.createAcademicAssessment({ ...payload, classId: selected.classId, subjectId: selected.subjectId });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.academicAssessments })
  });

  const deleteMut = useMutation({
    mutationFn: (assessmentId: string) => api.deleteAcademicAssessment(assessmentId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.academicAssessments });
      if (selected) void queryClient.invalidateQueries({ queryKey: queryKeys.classAcademicSummary(selected.classId) });
    },
    onError: (error) => Alert.alert("Silinemedi", error instanceof Error ? error.message : "Not kalemi silinemedi.")
  });

  function confirmDelete(item: AcademicAssessment, gradedCount: number) {
    Alert.alert(
      "Not kalemi silinsin mi?",
      gradedCount > 0
        ? `"${item.name}" ve girilmiş ${gradedCount} öğrenci notu silinecek. Bu işlem geri alınamaz.`
        : `"${item.name}" silinecek.`,
      [
        { text: "Vazgeç", style: "cancel" },
        { text: "Sil", style: "destructive", onPress: () => deleteMut.mutate(item.id) }
      ]
    );
  }

  const loading = calendarQ.isLoading || assessmentsQ.isLoading;
  const error = calendarQ.error ?? assessmentsQ.error;
  const refetchAll = () => {
    void calendarQ.refetch();
    void studentsQ.refetch();
    void assessmentsQ.refetch();
    resultQs.forEach((query) => void query.refetch());
  };

  const header =
    courses.length > 0 ? (
      <ScrollView horizontal contentContainerStyle={styles.courseRow} showsHorizontalScrollIndicator={false} style={styles.courseScroll}>
        {courses.map((course) => {
          const active = course.key === selected?.key;
          return (
            <Pressable
              key={course.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setSelectedKey(course.key)}
              style={[styles.courseChip, active && styles.courseChipActive]}
            >
              <Text style={[styles.courseClass, active && styles.courseClassActive]}>{course.className}</Text>
              <Text numberOfLines={1} style={[styles.courseSubject, active && styles.courseSubjectActive]}>
                {course.subjectName}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    ) : undefined;

  return (
    <>
      <PageSheet
        header={header}
        layout={scope === "principal" ? "stack" : "tab"}
        refreshing={calendarQ.isRefetching || assessmentsQ.isRefetching}
        subtitle={scope === "principal" ? "Tüm sınıfların sınav ve değerlendirme notları" : "Sınav, performans ödevi ve davranış notları"}
        title={scope === "principal" ? "Akademik" : "Not girişi"}
        onRefresh={refetchAll}
      >
        {loading ? <LoadingBlock /> : null}
        {!loading && error ? <ErrorState message={error.message} onRetry={refetchAll} /> : null}
        {!loading && !error && courses.length === 0 ? (
          <EmptyState message="Not girebilmek için size atanmış bir ders olmalı." title="Ders bulunamadı" />
        ) : null}

        {!loading && !error && selected ? (
          <>
            <View style={styles.summary}>
              <View style={styles.summaryCopy}>
                <Text style={styles.summaryTitle}>
                  {selected.className} · {selected.subjectName}
                </Text>
                <Text style={styles.summaryMeta}>
                  {courseItems.length} not kalemi · {studentCount} öğrenci
                </Text>
              </View>
              <Pressable
                accessibilityLabel="Yeni not kalemi ekle"
                accessibilityRole="button"
                onPress={() => setSheet({ open: true, editing: null, initialType: typeFilter === "all" ? undefined : typeFilter })}
                style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
              >
                <Plus color="#fff" size={18} strokeWidth={2.4} />
                <Text style={styles.addBtnText}>Yeni kalem</Text>
              </Pressable>
            </View>

            {usedTypes.length > 1 ? (
              <ScrollView horizontal contentContainerStyle={styles.filterRow} showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
                <FilterChip active={typeFilter === "all"} label="Tümü" onPress={() => setTypeFilter("all")} />
                {usedTypes.map((meta) => (
                  <FilterChip key={meta.type} active={typeFilter === meta.type} label={meta.label} onPress={() => setTypeFilter(meta.type)} />
                ))}
              </ScrollView>
            ) : null}

            {courseItems.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>Henüz not kalemi yok</Text>
                <Text style={styles.emptyText}>
                  Bu ders için sınav, performans ödevi ya da sınıf içi davranış notu ekleyin; ardından öğrenci notlarını girin.
                </Text>
                <View style={styles.quickList}>
                  {QUICK_START.map((item) => {
                    const meta = gradeTypeMeta(item.type);
                    const tone = accents[meta.accent];
                    return (
                      <Pressable
                        key={item.type}
                        accessibilityRole="button"
                        onPress={() => setSheet({ open: true, editing: null, initialType: item.type })}
                        style={({ pressed }) => [styles.quickRow, pressed && styles.pressed]}
                      >
                        <View style={[styles.quickIcon, { backgroundColor: tone.bg }]}>
                          <meta.icon color={tone.fg} size={18} strokeWidth={2.1} />
                        </View>
                        <Text style={styles.quickLabel}>{item.label}</Text>
                        <ChevronRight color={colors.textMuted} size={18} strokeWidth={2} />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {visibleItems.map((item) => {
              const meta = gradeTypeMeta(item.assessmentType);
              const tone = accents[meta.accent];
              const results = resultsById.get(item.id);
              const graded = results?.length ?? 0;
              const average = results ? averageScore(results) : null;
              const total = Math.max(studentCount, graded);
              const done = total > 0 && graded >= total;
              return (
                <Pressable
                  key={item.id}
                  accessibilityHint="Öğrenci notlarını girmek için dokunun"
                  accessibilityLabel={`${item.name}, ${meta.label}, ${graded} / ${total} not girildi`}
                  // Kartın içinde düzenle ve sil düğmeleri var; kartın kendisi de "button" olursa
                  // web'de iç içe <button> oluşur. Kart bir sayfaya götürdüğü için "link".
                  accessibilityRole="link"
                  onPress={() => router.push(`/(app)/${scope}/grade-entry/${item.id}` as never)}
                  style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                >
                  <View style={styles.cardTop}>
                    <View style={[styles.cardIcon, { backgroundColor: tone.bg }]}>
                      <meta.icon color={tone.fg} size={20} strokeWidth={2.1} />
                    </View>
                    <View style={styles.cardCopy}>
                      <Text numberOfLines={2} style={styles.cardTitle}>
                        {item.name}
                      </Text>
                      <Text numberOfLines={1} style={styles.cardMeta}>
                        <Text style={{ color: tone.fg, fontWeight: "600" }}>{meta.label}</Text> · {formatGradeDate(item.assessmentDate)} ·{" "}
                        {formatGradeNumber(item.maxScore)} puan
                      </Text>
                    </View>
                    <ChevronRight color={colors.textMuted} size={20} strokeWidth={2} />
                  </View>

                  <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${total > 0 ? Math.min(100, (graded / total) * 100) : 0}%` }, done && styles.progressDone]} />
                  </View>

                  <View style={styles.cardBottom}>
                    <Text style={styles.cardStat}>
                      {graded === 0 ? "Not girilmedi" : done ? "Tüm notlar girildi" : `${graded}/${total} not girildi`}
                      {average !== null ? ` · Ort. ${formatGradeNumber(Math.round(average * 10) / 10)}` : ""}
                    </Text>
                    <View style={styles.cardActions}>
                      <Pressable
                        accessibilityLabel={`${item.name} düzenle`}
                        accessibilityRole="button"
                        hitSlop={6}
                        onPress={() => setSheet({ open: true, editing: item })}
                        style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
                      >
                        <Pencil color={colors.accent} size={17} strokeWidth={2.1} />
                      </Pressable>
                      <Pressable
                        accessibilityLabel={`${item.name} sil`}
                        accessibilityRole="button"
                        disabled={deleteMut.isPending}
                        hitSlop={6}
                        onPress={() => confirmDelete(item, graded)}
                        style={({ pressed }) => [styles.iconBtn, styles.iconBtnDanger, pressed && styles.pressed]}
                      >
                        <Trash2 color={colors.danger} size={17} strokeWidth={2.1} />
                      </Pressable>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </>
        ) : null}
      </PageSheet>

      <TeacherGradeItemSheet
        contextLabel={selected ? `${selected.className} · ${selected.subjectName}` : ""}
        editing={sheet.editing}
        existing={courseItems}
        initialType={sheet.initialType}
        saving={saveMut.isPending}
        visible={sheet.open}
        onClose={() => setSheet((current) => ({ ...current, open: false }))}
        onSubmit={async (payload) => {
          await saveMut.mutateAsync(payload);
        }}
      />
    </>
  );
}

function FilterChip({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.filterChip, active && styles.filterChipActive]}>
      <Text style={[styles.filterText, active && styles.filterTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  // Renkli alandaki sınıf · ders seçici; kenar boşluğunu aşıp ekran kenarına kadar kayar.
  courseScroll: { marginHorizontal: -20 },
  courseRow: { gap: 8, paddingHorizontal: 20 },
  courseChip: {
    minWidth: 96,
    maxWidth: 190,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    gap: 1
  },
  courseChipActive: { backgroundColor: "#ffffff", borderColor: "#ffffff" },
  courseClass: { fontSize: 16, fontWeight: "700", color: "#ffffff", letterSpacing: -0.2 },
  courseClassActive: { color: "#0f3fb5" },
  courseSubject: { fontSize: 12.5, fontWeight: "500", color: "rgba(255,255,255,0.88)" },
  courseSubjectActive: { color: "#46506a" },

  summary: { flexDirection: "row", alignItems: "center", gap: 12 },
  summaryCopy: { flex: 1, minWidth: 0, gap: 2 },
  summaryTitle: { fontSize: 18, fontWeight: "700", color: colors.text, letterSpacing: -0.3 },
  summaryMeta: { fontSize: 13, color: colors.textMuted },
  addBtn: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.primary
  },
  addBtnText: { fontSize: 14, fontWeight: "600", color: "#fff" },

  filterScroll: { marginHorizontal: -16 },
  filterRow: { gap: 8, paddingHorizontal: 16 },
  filterChip: {
    minHeight: 38,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  filterChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
  filterText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  filterTextActive: { color: colors.primaryText },

  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    gap: 8
  },
  emptyTitle: { fontSize: 17, fontWeight: "600", color: colors.text },
  emptyText: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted },
  quickList: { marginTop: 6, gap: 8 },
  quickRow: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border
  },
  quickIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  quickLabel: { flex: 1, fontSize: 14.5, fontWeight: "600", color: colors.text },

  card: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12
  },
  cardPressed: { backgroundColor: colors.surfaceAlt },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  cardIcon: { width: 46, height: 46, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  cardCopy: { flex: 1, minWidth: 0, gap: 3 },
  cardTitle: { fontSize: 16, lineHeight: 21, fontWeight: "600", color: colors.text, letterSpacing: -0.2 },
  cardMeta: { fontSize: 12.5, color: colors.textMuted },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: "hidden" },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: colors.primaryLight },
  progressDone: { backgroundColor: colors.success },
  cardBottom: { flexDirection: "row", alignItems: "center", gap: 10 },
  cardStat: { flex: 1, fontSize: 13, fontWeight: "500", color: colors.textSecondary },
  cardActions: { flexDirection: "row", gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.accentLight
  },
  iconBtnDanger: { backgroundColor: colors.dangerSoft }
});

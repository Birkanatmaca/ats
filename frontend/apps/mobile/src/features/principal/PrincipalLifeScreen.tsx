import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpenCheck, Plus, Soup, UsersRound } from "lucide-react-native";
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
import { formatDate } from "@/shared/utils/labels";

function todayISODate() {
  return new Date().toISOString().slice(0, 10);
}

function isoAt(date: string, time: string) {
  return new Date(`${date}T${time}:00`).toISOString();
}

function mealTypeLabel(value: string) {
  if (value === "breakfast") return "Kahvaltı";
  if (value === "snack") return "Ara öğün";
  return "Öğle";
}

function attendanceLabel(value: string) {
  if (value === "absent") return "Devamsız";
  if (value === "excused") return "Mazeretli";
  return "Katıldı";
}

function membershipLabel(value: string) {
  if (value === "waitlisted") return "Bekleme";
  if (value === "left") return "Ayrıldı";
  return "Aktif";
}

export function PrincipalLifeScreen() {
  const queryClient = useQueryClient();
  const mealsQ = useQuery({ queryKey: queryKeys.lifeMeals, queryFn: () => api.lifeMeals() });
  const sessionsQ = useQuery({ queryKey: queryKeys.studySessions, queryFn: () => api.studySessions() });
  const clubsQ = useQuery({ queryKey: queryKeys.clubs, queryFn: () => api.clubs() });
  const teachersQ = useQuery({ queryKey: queryKeys.principalTeachers, queryFn: () => api.principalTeachers() });
  const rosterQ = usePrincipalRoster();

  const [mealDate, setMealDate] = useState(todayISODate());
  const [mealTitle, setMealTitle] = useState("Yeni öğle menüsü");
  const [mealDescription, setMealDescription] = useState("Çorba, ana yemek ve salata");
  const [allergens, setAllergens] = useState("Süt, Gluten");
  const [studyTitle, setStudyTitle] = useState("Yeni matematik etüdü");
  const [studyDate, setStudyDate] = useState(todayISODate());
  const [studyStart, setStudyStart] = useState("15:30");
  const [studyEnd, setStudyEnd] = useState("16:20");
  const [clubName, setClubName] = useState("Yeni kulüp");
  const [clubCapacity, setClubCapacity] = useState("12");
  const [error, setError] = useState<string | null>(null);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.lifeMeals });
    void queryClient.invalidateQueries({ queryKey: queryKeys.studySessions });
    void queryClient.invalidateQueries({ queryKey: queryKeys.clubs });
  };

  const createMealMut = useMutation({
    mutationFn: () => {
      if (!mealDate.trim() || !mealTitle.trim()) throw new Error("Tarih ve menü başlığı zorunludur.");
      return api.createLifeMeal({
        date: mealDate.trim(),
        mealType: "lunch",
        title: mealTitle.trim(),
        description: mealDescription.trim(),
        allergens: allergens
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      });
    },
    onSuccess: invalidate
  });

  const createStudyMut = useMutation({
    mutationFn: () => {
      const classId = rosterQ.data?.classes?.[0]?.id;
      const teacherUserId = teachersQ.data?.find((teacher) => teacher.role === "teacher")?.id ?? teachersQ.data?.[0]?.id;
      if (!studyTitle.trim() || !classId) throw new Error("Etüt için başlık ve sınıf gerekir.");
      return api.createStudySession({
        title: studyTitle.trim(),
        classId,
        teacherUserId,
        startsAt: isoAt(studyDate, studyStart),
        endsAt: isoAt(studyDate, studyEnd),
        capacity: 8
      });
    },
    onSuccess: invalidate
  });

  const recordAttendanceMut = useMutation({
    mutationFn: () => {
      const session = sessionsQ.data?.[0];
      const student = rosterQ.data?.students?.find((item) => item.classId === session?.classId) ?? rosterQ.data?.students?.[0];
      if (!session || !student) throw new Error("Katılım için etüt ve öğrenci gerekir.");
      return api.recordStudyAttendance(session.id, [{ studentId: student.id, status: "attended" }]);
    },
    onSuccess: invalidate
  });

  const createClubMut = useMutation({
    mutationFn: () => {
      const capacity = Number.parseInt(clubCapacity, 10);
      const advisorUserId = teachersQ.data?.find((teacher) => teacher.role === "teacher")?.id ?? teachersQ.data?.[0]?.id;
      if (!clubName.trim() || !Number.isFinite(capacity) || capacity <= 0) throw new Error("Kulüp adı ve kapasite zorunludur.");
      return api.createClub({ name: clubName.trim(), capacity, advisorUserId, description: "Okul yaşamı kulübü" });
    },
    onSuccess: invalidate
  });

  const addMembershipMut = useMutation({
    mutationFn: () => {
      const club = clubsQ.data?.[0];
      const student = rosterQ.data?.students?.[0];
      if (!club || !student) throw new Error("Üyelik için kulüp ve öğrenci gerekir.");
      return api.addClubMembership(club.id, { studentId: student.id, status: "active" });
    },
    onSuccess: invalidate
  });

  const meals = mealsQ.data ?? [];
  const sessions = sessionsQ.data ?? [];
  const clubs = clubsQ.data ?? [];
  const attendanceCount = sessions.reduce((sum, item) => sum + item.attendance.length, 0);
  const membershipCount = clubs.reduce((sum, item) => sum + item.memberships.length, 0);
  const loading = mealsQ.isLoading || sessionsQ.isLoading || clubsQ.isLoading;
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
            { label: "Menü", value: meals.length },
            { label: "Etüt", value: sessions.length },
            { label: "Katılım", value: attendanceCount },
            { label: "Üyelik", value: membershipCount }
          ]}
        />
      }
      layout="stack"
      refreshing={mealsQ.isRefetching || sessionsQ.isRefetching || clubsQ.isRefetching}
      subtitle="Yemek menüsü, etütler ve kulüpler"
      title="Okul yaşamı"
      onRefresh={() => {
        void mealsQ.refetch();
        void sessionsQ.refetch();
        void clubsQ.refetch();
      }}
    >
      {error ? <ErrorState message={error} onRetry={() => setError(null)} /> : null}
      {loading ? <LoadingBlock /> : null}

      <Text accessibilityRole="header" style={styles.sectionTitle}>
        Haftalık menü
      </Text>
      {!loading && meals.length === 0 ? <Text style={styles.emptyText}>Henüz menü eklenmemiş.</Text> : null}
      {meals.slice(0, 5).map((meal) => (
        <View key={meal.id} style={styles.card}>
          <View style={styles.row}>
            <View style={[styles.iconWrap, { backgroundColor: accents.amber.bg }]}>
              <Soup color={accents.amber.fg} size={19} strokeWidth={2.1} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.title}>{meal.title}</Text>
              <Text style={styles.meta}>
                {formatDate(meal.date)} · {mealTypeLabel(meal.mealType)}
              </Text>
            </View>
          </View>
          {meal.allergens.length > 0 ? <Text style={styles.alertText}>Alerjen: {meal.allergens.join(", ")}</Text> : null}
        </View>
      ))}

      <Text accessibilityRole="header" style={[styles.sectionTitle, styles.sectionGap]}>
        Etütler
      </Text>
      {!loading && sessions.length === 0 ? <Text style={styles.emptyText}>Henüz etüt oluşturulmamış.</Text> : null}
      {sessions.slice(0, 4).map((session) => (
        <View key={session.id} style={styles.card}>
          <View style={styles.row}>
            <View style={[styles.iconWrap, { backgroundColor: accents.green.bg }]}>
              <BookOpenCheck color={accents.green.fg} size={19} strokeWidth={2.1} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.title}>{session.title}</Text>
              <Text style={styles.meta}>
                {session.className || "Genel"} · {session.teacherName || "Öğretmen yok"} · {session.attendance.length}/{session.capacity}
              </Text>
            </View>
          </View>
          {session.attendance.slice(0, 2).map((item) => (
            <Text key={item.id} style={styles.smallLine}>
              {item.studentName} · {attendanceLabel(item.status)}
            </Text>
          ))}
        </View>
      ))}

      <Text accessibilityRole="header" style={[styles.sectionTitle, styles.sectionGap]}>
        Kulüpler
      </Text>
      {!loading && clubs.length === 0 ? <Text style={styles.emptyText}>Henüz kulüp oluşturulmamış.</Text> : null}
      {clubs.slice(0, 4).map((club) => (
        <View key={club.id} style={styles.card}>
          <View style={styles.row}>
            <View style={[styles.iconWrap, { backgroundColor: accents.blue.bg }]}>
              <UsersRound color={accents.blue.fg} size={19} strokeWidth={2.1} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.title}>{club.name}</Text>
              <Text style={styles.meta}>
                {club.advisorName || "Danışman yok"} · {club.memberships.length}/{club.capacity}
              </Text>
            </View>
          </View>
          {club.capacityWarning ? <Text style={styles.alertText}>{club.capacityWarning}</Text> : null}
          {club.memberships.slice(0, 2).map((item) => (
            <Text key={item.id} style={styles.smallLine}>
              {item.studentName} · {membershipLabel(item.status)}
            </Text>
          ))}
        </View>
      ))}

      <Text accessibilityRole="header" style={[styles.sectionTitle, styles.sectionGap]}>
        Hızlı okul yaşamı kurulumu
      </Text>
      <View style={styles.card}>
        <Text style={styles.formTitle}>Yemek menüsü</Text>
        <Field label="Menü tarihi" onChangeText={setMealDate} value={mealDate} />
        <Field label="Menü başlığı" onChangeText={setMealTitle} value={mealTitle} />
        <Field label="Açıklama" onChangeText={setMealDescription} value={mealDescription} />
        <Field label="Alerjenler" onChangeText={setAllergens} value={allergens} />
        <ActionButton loading={createMealMut.isPending} onPress={() => run(() => createMealMut.mutateAsync())} title="Öğle menüsü ekle" />
      </View>

      <View style={styles.card}>
        <Text style={styles.formTitle}>Etüt</Text>
        <Field label="Etüt başlığı" onChangeText={setStudyTitle} value={studyTitle} />
        <View style={styles.inlineFields}>
          <View style={styles.inlineField}>
            <Field label="Tarih" onChangeText={setStudyDate} value={studyDate} />
          </View>
          <View style={styles.inlineField}>
            <Field label="Başlangıç" onChangeText={setStudyStart} value={studyStart} />
          </View>
          <View style={styles.inlineField}>
            <Field label="Bitiş" onChangeText={setStudyEnd} value={studyEnd} />
          </View>
        </View>
        <ActionButton loading={createStudyMut.isPending} onPress={() => run(() => createStudyMut.mutateAsync())} title="Etüt oluştur" />
        <ActionButton loading={recordAttendanceMut.isPending} onPress={() => run(() => recordAttendanceMut.mutateAsync())} title="İlk etüde katılım işle" />
      </View>

      <View style={styles.card}>
        <Text style={styles.formTitle}>Kulüp</Text>
        <Field label="Kulüp adı" onChangeText={setClubName} value={clubName} />
        <Field keyboardType="numeric" label="Kontenjan" onChangeText={setClubCapacity} value={clubCapacity} />
        <ActionButton loading={createClubMut.isPending} onPress={() => run(() => createClubMut.mutateAsync())} title="Kulüp oluştur" />
        <Text style={styles.assignText}>Üyelik hedefi: {firstStudentName}</Text>
        <ActionButton loading={addMembershipMut.isPending} onPress={() => run(() => addMembershipMut.mutateAsync())} title="İlk öğrenciye kulüp ata" />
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
  iconWrap: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: colors.text },
  meta: { fontSize: 12.5, color: colors.textMuted },
  alertText: { fontSize: 12.5, fontWeight: "600", color: colors.danger },
  smallLine: { fontSize: 12.5, color: colors.textSecondary },
  formTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  field: { gap: 6 },
  fieldLabel: { fontSize: 12.5, fontWeight: "600", color: colors.textMuted },
  input: {
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: 12,
    fontSize: 14.5,
    color: colors.text
  },
  inlineFields: { flexDirection: "row", gap: 8 },
  inlineField: { flex: 1 },
  actionBtn: {
    minHeight: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14
  },
  actionBtnDisabled: { opacity: 0.6 },
  actionBtnText: { color: "#ffffff", fontSize: 14.5, fontWeight: "600" },
  assignText: { fontSize: 12.5, color: colors.textMuted }
});

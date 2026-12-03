import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, KeyRound, Mail, Phone, Plus, Search, UserPlus, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Alert } from "@/shared/ui/alert";
import { api } from "@/shared/api/client";
import { queryKeys } from "@/shared/api/queryKeys";
import type { ManagedGuardian, PrincipalRosterStudent } from "@/shared/api/types";
import { accents, colors, radius } from "@/shared/theme/colors";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SheetStats } from "@/shared/ui/SheetStats";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RELATIONS = ["Anne", "Baba", "Vasi", "Diğer"];

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
}

function studentLabel(student: PrincipalRosterStudent) {
  return `${student.firstName} ${student.lastName}`.trim();
}

/**
 * Müdür veli yönetimi: veli hesapları, bağlı öğrenciler, iletişim bilgisi, hesap durumu ve geçici şifre.
 * Veli hesabı açmak için sağ üstteki artıya dokunulur.
 */
export function PrincipalGuardiansScreen() {
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const query = useQuery({ queryKey: queryKeys.principalGuardians, queryFn: () => api.principalGuardians() });
  const studentsQ = useQuery({ queryKey: ["principal.gradeStudents"], queryFn: () => api.listStudents() });

  const guardians = useMemo(
    () => [...(query.data ?? [])].sort((a, b) => a.fullName.localeCompare(b.fullName, "tr")),
    [query.data]
  );
  const visible = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr");
    if (!q) return guardians;
    return guardians.filter((item) =>
      `${item.fullName} ${item.email} ${item.phone} ${(item.students ?? []).map((s) => `${s.studentName} ${s.className}`).join(" ")}`
        .toLocaleLowerCase("tr")
        .includes(q)
    );
  }, [guardians, search]);

  const activeCount = guardians.filter((item) => item.status === "active").length;
  const linkedCount = new Set(guardians.flatMap((item) => (item.students ?? []).map((s) => s.studentId))).size;
  const openItem = guardians.find((item) => item.id === openId) ?? null;

  return (
    <>
      <PageSheet
        header={
          <SheetStats
            items={[
              { label: "Veli", value: guardians.length },
              { label: "Aktif hesap", value: activeCount },
              { label: "Bağlı öğrenci", value: linkedCount }
            ]}
          />
        }
        layout="stack"
        refreshing={query.isRefetching}
        subtitle="Veli hesapları ve bağlı öğrenciler"
        title="Veliler"
        trailing={
          <Pressable
            accessibilityLabel="Veli hesabı ekle"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => setCreating(true)}
            style={({ pressed }) => [styles.barBtn, pressed && styles.pressed]}
          >
            <Plus color="#ffffff" size={22} strokeWidth={2.3} />
          </Pressable>
        }
        onRefresh={() => void query.refetch()}
      >
        <View style={styles.searchWrap}>
          <Search color={colors.textMuted} size={18} strokeWidth={2} />
          <TextInput
            accessibilityLabel="Veli, öğrenci ya da telefon ara"
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setSearch}
            placeholder="Veli, öğrenci ya da telefon ara"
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

        {query.isLoading ? (
          <LoadingBlock />
        ) : query.isError ? (
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        ) : visible.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{guardians.length === 0 ? "Henüz veli hesabı yok" : "Aramaya uyan veli yok"}</Text>
            <Text style={styles.emptyText}>
              {guardians.length === 0 ? "Veli hesabı açınca veli, çocuğunun bilgilerini uygulamadan görebilir." : "Aramayı değiştirin."}
            </Text>
            {guardians.length === 0 ? (
              <Pressable accessibilityRole="button" onPress={() => setCreating(true)} style={({ pressed }) => [styles.emptyBtn, pressed && styles.pressed]}>
                <UserPlus color="#ffffff" size={18} strokeWidth={2.2} />
                <Text style={styles.emptyBtnText}>Veli hesabı ekle</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={styles.listCard}>
            {visible.map((item, index) => {
              const students = item.students ?? [];
              return (
                <Pressable
                  key={item.id}
                  accessibilityHint="Düzenlemek için dokunun"
                  accessibilityLabel={`${item.fullName}, ${students.length} öğrenci${item.status === "passive" ? ", pasif hesap" : ""}`}
                  accessibilityRole="button"
                  onPress={() => setOpenId(item.id)}
                  style={({ pressed }) => [styles.row, index > 0 && styles.rowDivider, pressed && styles.pressed]}
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initials(item.fullName) || "?"}</Text>
                  </View>
                  <View style={styles.rowCopy}>
                    <View style={styles.rowTitleLine}>
                      <Text numberOfLines={1} style={styles.rowTitle}>
                        {item.fullName}
                      </Text>
                      {item.status === "passive" ? (
                        <View style={styles.passiveTag}>
                          <Text style={styles.passiveText}>Pasif</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text numberOfLines={1} style={styles.rowMeta}>
                      {students.length === 0
                        ? "Bağlı öğrenci yok"
                        : students.map((student) => `${student.studentName} (${student.className})`).join(", ")}
                    </Text>
                  </View>
                  <ChevronRight color={colors.textMuted} size={18} strokeWidth={2} />
                </Pressable>
              );
            })}
          </View>
        )}
      </PageSheet>

      <GuardianDetailSheet guardian={openItem} students={studentsQ.data ?? []} onClose={() => setOpenId(null)} />
      <GuardianCreateSheet students={studentsQ.data ?? []} visible={creating} onClose={() => setCreating(false)} />
    </>
  );
}

/** Veli ayrıntısı: iletişim, ad ve telefon düzenleme, bağlı öğrenciler, hesap durumu ve şifre sıfırlama. */
function GuardianDetailSheet({
  guardian,
  students,
  onClose
}: {
  guardian: ManagedGuardian | null;
  students: PrincipalRosterStudent[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [shown, setShown] = useState<ManagedGuardian | null>(guardian);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guardianId = guardian?.id ?? null;
  useEffect(() => {
    if (guardian) setShown(guardian);
  }, [guardian]);
  useEffect(() => {
    if (!guardian) return;
    setFirstName(guardian.firstName);
    setLastName(guardian.lastName);
    setPhone(guardian.phone ?? "");
    setPicking(false);
    setError(null);
    // Yalnızca başka bir veli açılınca sıfırla; kayıt sonrası yenilenen veri yazılanı silmesin.
  }, [guardianId]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.principalGuardians });
  const fail = (title: string) => (err: unknown) => Alert.alert(title, err instanceof Error ? err.message : "İşlem tamamlanamadı.");

  const saveMut = useMutation({
    mutationFn: (id: string) => api.updatePrincipalGuardian(id, { firstName: firstName.trim(), lastName: lastName.trim(), phone: phone.trim() }),
    onSuccess: () => {
      void refresh();
      onClose();
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Veli bilgileri kaydedilemedi.")
  });
  const statusMut = useMutation({
    mutationFn: (payload: { id: string; status: "active" | "passive" }) => api.setPrincipalGuardianStatus(payload.id, payload.status),
    onSuccess: () => void refresh(),
    onError: fail("Durum değiştirilemedi")
  });
  const resetMut = useMutation({
    mutationFn: (id: string) => api.resetPrincipalGuardianPassword(id),
    onSuccess: (result) =>
      Alert.alert("Geçici şifre", `${result.temporaryPassword}\n\nVeliye iletin; ilk girişte yeni şifre belirlemesi istenir.`),
    onError: fail("Şifre sıfırlanamadı")
  });
  const linkMut = useMutation({
    mutationFn: (payload: { id: string; studentId: string }) => api.linkPrincipalGuardianStudent(payload.id, { studentId: payload.studentId }),
    onSuccess: () => {
      setPicking(false);
      void refresh();
    },
    onError: fail("Öğrenci bağlanamadı")
  });
  const unlinkMut = useMutation({
    mutationFn: (payload: { id: string; studentId: string }) => api.unlinkPrincipalGuardianStudent(payload.id, payload.studentId),
    onSuccess: () => void refresh(),
    onError: fail("Bağlantı kaldırılamadı")
  });

  const item = guardian ?? shown;
  const linked = item?.students ?? [];
  const linkedIds = new Set(linked.map((student) => student.studentId));
  const dirty = Boolean(item) && (firstName.trim() !== item!.firstName || lastName.trim() !== item!.lastName || phone.trim() !== (item!.phone ?? ""));
  const canSave = dirty && Boolean(firstName.trim() && lastName.trim()) && !saveMut.isPending;
  const passive = item?.status === "passive";

  return (
    <BottomSheet
      avoidKeyboard
      footer={
        <View style={styles.footerRow}>
          <Pressable disabled={saveMut.isPending} onPress={onClose} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
            <Text style={styles.secondaryBtnText}>Kapat</Text>
          </Pressable>
          <Pressable
            disabled={!canSave}
            onPress={() => item && saveMut.mutate(item.id)}
            style={({ pressed }) => [styles.primaryBtn, !canSave && styles.disabled, pressed && styles.pressed]}
          >
            {saveMut.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Kaydet</Text>}
          </Pressable>
        </View>
      }
      subtitle={item?.email}
      title={item?.fullName ?? "Veli"}
      visible={Boolean(guardian)}
      onClose={onClose}
    >
      <ScrollView bounces={false} contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.contactRow}>
          <ContactButton
            disabled={!item?.phone}
            icon={Phone}
            label={item?.phone ? "Ara" : "Telefon yok"}
            onPress={() => item?.phone && void Linking.openURL(`tel:${item.phone.replace(/\s+/g, "")}`).catch(() => undefined)}
          />
          <ContactButton
            icon={Mail}
            label="E-posta gönder"
            onPress={() => item && void Linking.openURL(`mailto:${item.email}`).catch(() => undefined)}
          />
        </View>

        <View style={styles.fieldRow}>
          <View style={[styles.field, styles.flex]}>
            <Text style={styles.label}>Ad</Text>
            <TextInput accessibilityLabel="Ad" onChangeText={setFirstName} style={styles.input} value={firstName} />
          </View>
          <View style={[styles.field, styles.flex]}>
            <Text style={styles.label}>Soyad</Text>
            <TextInput accessibilityLabel="Soyad" onChangeText={setLastName} style={styles.input} value={lastName} />
          </View>
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Telefon</Text>
          <TextInput
            accessibilityLabel="Telefon"
            keyboardType="phone-pad"
            onChangeText={setPhone}
            placeholder="05xx xxx xx xx"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={phone}
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Bağlı öğrenciler</Text>
          <View style={styles.box}>
            {linked.length === 0 ? <Text style={styles.boxEmpty}>Bu veliye bağlı öğrenci yok.</Text> : null}
            {linked.map((student, index) => (
              <View key={student.studentId} style={[styles.boxRow, index > 0 && styles.rowDivider]}>
                <View style={styles.rowCopy}>
                  <Text numberOfLines={1} style={styles.boxTitle}>
                    {student.studentName}
                  </Text>
                  <Text numberOfLines={1} style={styles.rowMeta}>
                    {student.className} · No {student.schoolNumber}
                    {student.relation ? ` · ${student.relation}` : ""}
                  </Text>
                </View>
                <Pressable
                  accessibilityLabel={`${student.studentName} bağlantısını kaldır`}
                  accessibilityRole="button"
                  disabled={unlinkMut.isPending}
                  hitSlop={6}
                  onPress={() =>
                    item &&
                    Alert.alert("Bağlantı kaldırılsın mı?", `${item.fullName} artık ${student.studentName} bilgilerini göremeyecek.`, [
                      { text: "Vazgeç", style: "cancel" },
                      { text: "Kaldır", style: "destructive", onPress: () => unlinkMut.mutate({ id: item.id, studentId: student.studentId }) }
                    ])
                  }
                  style={({ pressed }) => [styles.dangerChip, pressed && styles.pressed]}
                >
                  <Text style={styles.dangerChipText}>Kaldır</Text>
                </Pressable>
              </View>
            ))}
          </View>
          {picking ? (
            <StudentPicker
              busy={linkMut.isPending}
              exclude={linkedIds}
              students={students}
              onPick={(studentId) => item && linkMut.mutate({ id: item.id, studentId })}
            />
          ) : (
            <Pressable accessibilityRole="button" onPress={() => setPicking(true)} style={({ pressed }) => [styles.linkBtn, pressed && styles.pressed]}>
              <Plus color={colors.accent} size={17} strokeWidth={2.3} />
              <Text style={styles.linkBtnText}>Öğrenci bağla</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Hesap</Text>
          <View style={styles.box}>
            <Pressable
              accessibilityRole="button"
              disabled={resetMut.isPending}
              onPress={() =>
                item &&
                Alert.alert("Şifre sıfırlansın mı?", "Velinin mevcut şifresi geçersiz olur ve yeni bir geçici şifre üretilir.", [
                  { text: "Vazgeç", style: "cancel" },
                  { text: "Sıfırla", onPress: () => resetMut.mutate(item.id) }
                ])
              }
              style={({ pressed }) => [styles.boxRow, pressed && styles.pressed]}
            >
              <KeyRound color={colors.accent} size={18} strokeWidth={2.1} />
              <Text style={[styles.boxTitle, styles.flex]}>Geçici şifre üret</Text>
              {resetMut.isPending ? <ActivityIndicator color={colors.accent} size="small" /> : <ChevronRight color={colors.textMuted} size={18} strokeWidth={2} />}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={statusMut.isPending}
              onPress={() => {
                if (!item) return;
                if (passive) return statusMut.mutate({ id: item.id, status: "active" });
                Alert.alert("Hesap pasife alınsın mı?", `${item.fullName} uygulamaya giriş yapamayacak. İstediğinizde yeniden etkinleştirebilirsiniz.`, [
                  { text: "Vazgeç", style: "cancel" },
                  { text: "Pasife al", style: "destructive", onPress: () => statusMut.mutate({ id: item.id, status: "passive" }) }
                ]);
              }}
              style={({ pressed }) => [styles.boxRow, styles.rowDivider, pressed && styles.pressed]}
            >
              <Text style={[styles.boxTitle, styles.flex, !passive && { color: colors.danger }]}>
                {passive ? "Hesabı yeniden etkinleştir" : "Hesabı pasife al"}
              </Text>
              {statusMut.isPending ? <ActivityIndicator color={colors.accent} size="small" /> : null}
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

function ContactButton({ icon: Icon, label, disabled, onPress }: { icon: typeof Phone; label: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.contactBtn, disabled && styles.disabled, pressed && styles.pressed]}
    >
      <Icon color={colors.accent} size={17} strokeWidth={2.1} />
      <Text style={styles.contactText}>{label}</Text>
    </Pressable>
  );
}

/** Ada, numaraya göre aranan öğrenci listesi; dokunulan öğrenci seçilir. */
function StudentPicker({
  students,
  exclude,
  selected,
  busy,
  onPick
}: {
  students: PrincipalRosterStudent[];
  exclude?: Set<string>;
  selected?: Set<string>;
  busy?: boolean;
  onPick: (studentId: string) => void;
}) {
  const [search, setSearch] = useState("");
  const options = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr");
    return students
      .filter((student) => !exclude?.has(student.id))
      .filter((student) => !q || `${studentLabel(student)} ${student.schoolNumber}`.toLocaleLowerCase("tr").includes(q))
      .sort((a, b) => studentLabel(a).localeCompare(studentLabel(b), "tr"))
      .slice(0, 8);
  }, [students, exclude, search]);

  return (
    <View style={styles.picker}>
      <TextInput
        accessibilityLabel="Öğrenci ara"
        autoCorrect={false}
        onChangeText={setSearch}
        placeholder="Öğrenci adı ya da numarası"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={search}
      />
      {options.length === 0 ? <Text style={styles.boxEmpty}>Eşleşen öğrenci yok.</Text> : null}
      {options.map((student) => {
        const active = selected?.has(student.id) ?? false;
        return (
          <Pressable
            key={student.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            disabled={busy}
            onPress={() => onPick(student.id)}
            style={({ pressed }) => [styles.pickerRow, active && styles.pickerRowActive, pressed && styles.pressed]}
          >
            <Text numberOfLines={1} style={[styles.boxTitle, styles.flex, active && { color: colors.primaryText }]}>
              {studentLabel(student)}
            </Text>
            <Text style={styles.rowMeta}>No {student.schoolNumber}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Yeni veli hesabı: e-posta, ad, yakınlık ve bağlanacak öğrenciler. Sonunda geçici şifre gösterilir. */
function GuardianCreateSheet({ visible, students, onClose }: { visible: boolean; students: PrincipalRosterStudent[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [relation, setRelation] = useState(RELATIONS[0]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setEmail("");
    setFirstName("");
    setLastName("");
    setRelation(RELATIONS[0]);
    setPicked(new Set());
    setError(null);
  }, [visible]);

  const createMut = useMutation({
    mutationFn: () =>
      api.provisionGuardian({
        email: email.trim().toLowerCase(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        studentIds: [...picked],
        relation
      }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.principalGuardians });
      onClose();
      Alert.alert(
        "Veli hesabı açıldı",
        `E-posta: ${result.email}\nGeçici şifre: ${result.temporaryPassword}\n\nBu bilgileri veliye iletin; ilk girişte yeni şifre belirlemesi istenir.`
      );
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Veli hesabı açılamadı.")
  });

  function submit() {
    if (!EMAIL_PATTERN.test(email.trim())) return setError("Geçerli bir e-posta adresi yazın.");
    if (!firstName.trim() || !lastName.trim()) return setError("Ad ve soyad zorunludur.");
    if (picked.size === 0) return setError("En az bir öğrenci seçin.");
    setError(null);
    createMut.mutate();
  }

  const pickedStudents = students.filter((student) => picked.has(student.id));

  return (
    <BottomSheet
      avoidKeyboard
      footer={
        <View style={styles.footerRow}>
          <Pressable disabled={createMut.isPending} onPress={onClose} style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}>
            <Text style={styles.secondaryBtnText}>Vazgeç</Text>
          </Pressable>
          <Pressable
            disabled={createMut.isPending}
            onPress={submit}
            style={({ pressed }) => [styles.primaryBtn, (pressed || createMut.isPending) && styles.pressed]}
          >
            {createMut.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Hesabı aç</Text>}
          </Pressable>
        </View>
      }
      subtitle="Veli, çocuğunun bilgilerini uygulamadan görür"
      title="Yeni veli hesabı"
      visible={visible}
      onClose={onClose}
    >
      <ScrollView bounces={false} contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={styles.label}>E-posta</Text>
          <TextInput
            accessibilityLabel="E-posta"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="veli@ornek.com"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={email}
          />
        </View>
        <View style={styles.fieldRow}>
          <View style={[styles.field, styles.flex]}>
            <Text style={styles.label}>Ad</Text>
            <TextInput accessibilityLabel="Ad" onChangeText={setFirstName} style={styles.input} value={firstName} />
          </View>
          <View style={[styles.field, styles.flex]}>
            <Text style={styles.label}>Soyad</Text>
            <TextInput accessibilityLabel="Soyad" onChangeText={setLastName} style={styles.input} value={lastName} />
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Yakınlık</Text>
          <View style={styles.chipRow}>
            {RELATIONS.map((option) => {
              const active = relation === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setRelation(option)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{option}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Öğrenciler{picked.size > 0 ? ` · ${picked.size} seçili` : ""}</Text>
          {pickedStudents.length > 0 ? (
            <View style={styles.chipRow}>
              {pickedStudents.map((student) => (
                <Pressable
                  key={student.id}
                  accessibilityLabel={`${studentLabel(student)} seçimini kaldır`}
                  accessibilityRole="button"
                  onPress={() =>
                    setPicked((current) => {
                      const next = new Set(current);
                      next.delete(student.id);
                      return next;
                    })
                  }
                  style={[styles.chip, styles.chipActive, styles.pickedChip]}
                >
                  <Text style={[styles.chipText, styles.chipTextActive]}>{studentLabel(student)}</Text>
                  <X color={colors.primaryText} size={14} strokeWidth={2.4} />
                </Pressable>
              ))}
            </View>
          ) : null}
          <StudentPicker
            selected={picked}
            students={students}
            onPick={(studentId) =>
              setPicked((current) => {
                const next = new Set(current);
                if (next.has(studentId)) next.delete(studentId);
                else next.add(studentId);
                return next;
              })
            }
          />
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.45 },
  flex: { flex: 1 },
  barBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.18)"
  },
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
  listCard: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, minHeight: 68 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: accents.blue.bg },
  avatarText: { fontSize: 14, fontWeight: "700", color: accents.blue.fg },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowTitleLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowTitle: { flexShrink: 1, fontSize: 15.5, fontWeight: "600", color: colors.text },
  rowMeta: { fontSize: 12.5, color: colors.textMuted },
  passiveTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.dangerSoft },
  passiveText: { fontSize: 11, fontWeight: "600", color: colors.danger },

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
  emptyBtn: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 18,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    marginTop: 8
  },
  emptyBtnText: { fontSize: 14.5, fontWeight: "600", color: "#ffffff" },

  sheetBody: { paddingHorizontal: 20, paddingBottom: 12, gap: 16 },
  errorCard: { backgroundColor: colors.dangerSoft, borderRadius: 12, padding: 12 },
  errorText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
  contactRow: { flexDirection: "row", gap: 10 },
  contactBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.surface
  },
  contactText: { fontSize: 13.5, fontWeight: "600", color: colors.accent },
  fieldRow: { flexDirection: "row", gap: 12 },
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
  box: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, overflow: "hidden" },
  boxRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 12, paddingVertical: 8 },
  boxTitle: { fontSize: 14.5, fontWeight: "600", color: colors.text },
  boxEmpty: { fontSize: 13, color: colors.textMuted, padding: 12 },
  dangerChip: { minHeight: 34, justifyContent: "center", paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.dangerSoft },
  dangerChipText: { fontSize: 12.5, fontWeight: "600", color: colors.danger },
  linkBtn: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, alignSelf: "flex-start" },
  linkBtnText: { fontSize: 14, fontWeight: "600", color: colors.accent },
  picker: { gap: 6 },
  pickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background
  },
  pickerRowActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 38,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  pickedChip: { flexDirection: "row", alignItems: "center", gap: 6 },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  chipTextActive: { color: colors.primaryText },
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
  primaryBtnText: { fontSize: 14, fontWeight: "600", color: "#fff" }
});

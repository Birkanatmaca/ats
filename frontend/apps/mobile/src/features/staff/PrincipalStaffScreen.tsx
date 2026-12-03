import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, ChevronRight, KeyRound, Phone, Plus, Repeat, Search, Trash2, UserPlus, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Alert } from "@/shared/ui/alert";
import { TeacherPagePermissions } from "@/features/delegation/TeacherPagePermissions";
import { parseTurkishDateInput } from "@/features/homework/homeworkUtils";
import {
  STAFF_TAGS,
  TASK_REPEATS,
  sortTasks,
  staffKeys,
  staffRoleLine,
  staffTagMeta,
  taskDueLabel,
  taskRepeatLabel
} from "@/features/staff/staffMeta";
import { api } from "@/shared/api/client";
import type { StaffMember, StaffTag, StaffTask, StaffTaskRepeat } from "@/shared/api/types";
import { accents, colors, radius } from "@/shared/theme/colors";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SheetStats } from "@/shared/ui/SheetStats";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
}

/**
 * Müdür personel yönetimi: öğretmen dışındaki çalışanların hesapları, görev alanları,
 * verilen görevler ve sayfa yetkileri. Personel hesabı sağ üstteki artıyla açılır.
 */
export function PrincipalStaffScreen() {
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState<StaffTag | "all">("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const query = useQuery({ queryKey: staffKeys.list, queryFn: () => api.principalStaff() });
  const staff = useMemo(() => [...(query.data ?? [])].sort((a, b) => a.fullName.localeCompare(b.fullName, "tr")), [query.data]);

  const usedTags = STAFF_TAGS.filter((meta) => staff.some((member) => member.tag === meta.tag));
  const visible = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr");
    return staff.filter((member) => {
      if (tag !== "all" && member.tag !== tag) return false;
      if (!q) return true;
      return `${member.fullName} ${member.email} ${member.phone} ${staffRoleLine(member)}`.toLocaleLowerCase("tr").includes(q);
    });
  }, [staff, search, tag]);

  const openTasks = staff.reduce((sum, member) => sum + member.openTasks, 0);
  const doneTasks = staff.reduce((sum, member) => sum + member.doneTasks, 0);
  const openItem = staff.find((member) => member.userId === openId) ?? null;

  return (
    <>
      <PageSheet
        header={
          <SheetStats
            items={[
              { label: "Personel", value: staff.length },
              { label: "Açık görev", value: openTasks },
              { label: "Tamamlanan", value: doneTasks }
            ]}
          />
        }
        layout="stack"
        refreshing={query.isRefetching}
        subtitle="Hesaplar, görevler ve yetkiler"
        title="Personel"
        trailing={
          <Pressable
            accessibilityLabel="Personel ekle"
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
            accessibilityLabel="Personel ara"
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setSearch}
            placeholder="Ad, görev ya da telefon ara"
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

        {usedTags.length > 1 ? (
          <ScrollView horizontal contentContainerStyle={styles.chipRow} showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
            <Chip active={tag === "all"} label={`Tümü · ${staff.length}`} onPress={() => setTag("all")} />
            {usedTags.map((meta) => (
              <Chip
                key={meta.tag}
                active={tag === meta.tag}
                label={`${meta.label} · ${staff.filter((member) => member.tag === meta.tag).length}`}
                onPress={() => setTag(meta.tag)}
              />
            ))}
          </ScrollView>
        ) : null}

        {query.isLoading ? (
          <LoadingBlock />
        ) : query.isError ? (
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        ) : visible.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{staff.length === 0 ? "Henüz personel yok" : "Aramaya uyan personel yok"}</Text>
            <Text style={styles.emptyText}>
              {staff.length === 0
                ? "Temizlik, yemekhane, servis ya da güvenlik görevlilerine hesap açın; görev verin ve tamamlandığını buradan takip edin."
                : "Aramayı ya da filtreyi değiştirin."}
            </Text>
            {staff.length === 0 ? (
              <Pressable accessibilityRole="button" onPress={() => setCreating(true)} style={({ pressed }) => [styles.emptyBtn, pressed && styles.pressed]}>
                <UserPlus color="#ffffff" size={18} strokeWidth={2.2} />
                <Text style={styles.emptyBtnText}>Personel ekle</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={styles.listCard}>
            {visible.map((member, index) => {
              const meta = staffTagMeta(member.tag);
              const tone = accents[meta.accent];
              return (
                <Pressable
                  key={member.userId}
                  accessibilityHint="Görev vermek ve düzenlemek için dokunun"
                  accessibilityLabel={`${member.fullName}, ${staffRoleLine(member)}, ${member.openTasks} açık görev${member.status === "passive" ? ", pasif hesap" : ""}`}
                  accessibilityRole="button"
                  onPress={() => setOpenId(member.userId)}
                  style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
                >
                  <View style={[styles.rowIcon, { backgroundColor: tone.bg }]}>
                    <meta.icon color={tone.fg} size={20} strokeWidth={2.1} />
                  </View>
                  <View style={styles.rowCopy}>
                    <View style={styles.rowTitleLine}>
                      <Text numberOfLines={1} style={styles.rowTitle}>
                        {member.fullName}
                      </Text>
                      {member.status === "passive" ? (
                        <View style={styles.passiveTag}>
                          <Text style={styles.passiveText}>Pasif</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text numberOfLines={1} style={styles.rowMeta}>
                      {staffRoleLine(member)}
                    </Text>
                  </View>
                  {member.openTasks > 0 ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{member.openTasks} görev</Text>
                    </View>
                  ) : null}
                  <ChevronRight color={colors.textMuted} size={18} strokeWidth={2} />
                </Pressable>
              );
            })}
          </View>
        )}
      </PageSheet>

      <StaffDetailSheet member={openItem} onClose={() => setOpenId(null)} />
      <StaffCreateSheet visible={creating} onClose={() => setCreating(false)} />
    </>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

/** Görev alanı seçimi: ikonlu kutular. */
function TagPicker({ value, onChange }: { value: StaffTag; onChange: (tag: StaffTag) => void }) {
  return (
    <View style={styles.tagGrid}>
      {STAFF_TAGS.map((meta) => {
        const active = meta.tag === value;
        const tone = accents[meta.accent];
        return (
          <Pressable
            key={meta.tag}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(meta.tag)}
            style={[styles.tagTile, active && { borderColor: tone.fg, backgroundColor: tone.bg }]}
          >
            <meta.icon color={active ? tone.fg : colors.textMuted} size={18} strokeWidth={2.1} />
            <Text numberOfLines={1} style={[styles.tagText, active && { color: tone.fg }]}>
              {meta.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Personel ayrıntısı: görevler, bilgiler, sayfa yetkileri ve hesap işlemleri. */
function StaffDetailSheet({ member, onClose }: { member: StaffMember | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [shown, setShown] = useState<StaffMember | null>(member);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [tag, setTag] = useState<StaffTag>("other");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Yeni görev formu
  const [taskTitle, setTaskTitle] = useState("");
  const [taskNote, setTaskNote] = useState("");
  const [taskDate, setTaskDate] = useState("");
  const [taskRepeat, setTaskRepeat] = useState<StaffTaskRepeat>("");
  const [taskError, setTaskError] = useState<string | null>(null);

  const userId = member?.userId ?? null;
  useEffect(() => {
    if (member) setShown(member);
  }, [member]);
  useEffect(() => {
    if (!member) return;
    setFullName(member.fullName);
    setPhone(member.phone ?? "");
    setTag(member.tag);
    setTitle(member.title ?? "");
    setError(null);
    setTaskTitle("");
    setTaskNote("");
    setTaskDate("");
    setTaskRepeat("");
    setTaskError(null);
    // Yalnızca başka bir personel açılınca sıfırla; kayıt sonrası yenilenen veri yazılanı silmesin.
  }, [userId]);

  const item = member ?? shown;
  const tasksQ = useQuery({
    queryKey: staffKeys.tasks(item?.userId),
    queryFn: () => api.principalStaffTasks(item!.userId),
    enabled: Boolean(member)
  });
  const tasks = useMemo(() => sortTasks(tasksQ.data ?? []), [tasksQ.data]);

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: staffKeys.list });
    if (item) void queryClient.invalidateQueries({ queryKey: staffKeys.tasks(item.userId) });
  }
  const fail = (heading: string) => (err: unknown) => Alert.alert(heading, err instanceof Error ? err.message : "İşlem tamamlanamadı.");

  const saveMut = useMutation({
    mutationFn: (id: string) => api.updateStaff(id, { fullName: fullName.trim(), phone: phone.trim(), tag, title: title.trim() }),
    onSuccess: () => {
      refresh();
      onClose();
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Personel bilgileri kaydedilemedi.")
  });
  const statusMut = useMutation({
    mutationFn: (payload: { id: string; status: "active" | "passive" }) => api.updateStaff(payload.id, { status: payload.status }),
    onSuccess: refresh,
    onError: fail("Durum değiştirilemedi")
  });
  const resetMut = useMutation({
    mutationFn: (id: string) => api.resetStaffPassword(id),
    onSuccess: (result) =>
      Alert.alert("Geçici şifre", `${result.temporaryPassword}\n\nPersonele iletin; ilk girişte yeni şifre belirlemesi istenir.`),
    onError: fail("Şifre sıfırlanamadı")
  });
  const addTaskMut = useMutation({
    mutationFn: (payload: { assigneeId: string; dueDate: string }) =>
      api.createStaffTask({
        assigneeId: payload.assigneeId,
        title: taskTitle.trim(),
        description: taskNote.trim(),
        dueDate: payload.dueDate,
        repeat: taskRepeat
      }),
    onSuccess: () => {
      setTaskTitle("");
      setTaskNote("");
      setTaskDate("");
      setTaskRepeat("");
      setTaskError(null);
      refresh();
    },
    onError: (err) => setTaskError(err instanceof Error ? err.message : "Görev verilemedi.")
  });
  const taskStatusMut = useMutation({
    mutationFn: (payload: { id: string; status: "todo" | "done" }) => api.updateStaffTask(payload.id, { status: payload.status }),
    onSuccess: refresh,
    onError: fail("Görev güncellenemedi")
  });
  const deleteTaskMut = useMutation({
    mutationFn: (taskId: string) => api.deleteStaffTask(taskId),
    onSuccess: refresh,
    onError: fail("Görev silinemedi")
  });

  const dirty =
    Boolean(item) &&
    (fullName.trim() !== item!.fullName || phone.trim() !== (item!.phone ?? "") || tag !== item!.tag || title.trim() !== (item!.title ?? ""));
  const canSave = dirty && Boolean(fullName.trim()) && !saveMut.isPending;
  const passive = item?.status === "passive";
  const dueIso = taskDate.trim() ? parseTurkishDateInput(taskDate) : "";
  const dateInvalid = taskDate.trim().length > 0 && !dueIso;

  function addTask() {
    if (!item) return;
    if (!taskTitle.trim()) return setTaskError("Göreve kısa bir başlık yazın.");
    if (dateInvalid) return setTaskError("Tarihi GG.AA.YYYY biçiminde yazın ya da boş bırakın.");
    setTaskError(null);
    addTaskMut.mutate({ assigneeId: item.userId, dueDate: dueIso ?? "" });
  }

  function confirmDeleteTask(task: StaffTask) {
    Alert.alert("Görev silinsin mi?", `"${task.title}" silinecek.`, [
      { text: "Vazgeç", style: "cancel" },
      { text: "Sil", style: "destructive", onPress: () => deleteTaskMut.mutate(task.id) }
    ]);
  }

  const meta = item ? staffTagMeta(item.tag) : null;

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
            onPress={() => item && saveMut.mutate(item.userId)}
            style={({ pressed }) => [styles.primaryBtn, !canSave && styles.disabled, pressed && styles.pressed]}
          >
            {saveMut.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Bilgileri kaydet</Text>}
          </Pressable>
        </View>
      }
      headerAccessory={
        meta ? (
          <View style={[styles.sheetIcon, { backgroundColor: accents[meta.accent].bg }]}>
            <meta.icon color={accents[meta.accent].fg} size={22} strokeWidth={2.1} />
          </View>
        ) : undefined
      }
      subtitle={item ? `${staffRoleLine(item)} · ${item.email}` : undefined}
      title={item?.fullName ?? "Personel"}
      visible={Boolean(member)}
      onClose={onClose}
    >
      <ScrollView bounces={false} contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Görevler */}
        <View style={styles.field}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Görevler</Text>
            <Text style={styles.sectionCount}>
              {tasks.filter((task) => task.status === "todo").length} açık · {tasks.filter((task) => task.status === "done").length} tamamlandı
            </Text>
          </View>

          <View style={styles.box}>
            {tasksQ.isLoading ? <ActivityIndicator color={colors.accent} style={styles.boxLoading} /> : null}
            {!tasksQ.isLoading && tasks.length === 0 ? <Text style={styles.boxEmpty}>Henüz görev verilmedi. Aşağıdan ilk görevi ekleyin.</Text> : null}
            {tasks.map((task, index) => {
              const due = taskDueLabel(task);
              const isDone = task.status === "done";
              return (
                <View key={task.id} style={[styles.taskRow, index > 0 && styles.divider]}>
                  <Pressable
                    accessibilityLabel={isDone ? `${task.title}, tamamlandı. Geri al` : `${task.title}, tamamlandı işaretle`}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isDone }}
                    disabled={taskStatusMut.isPending}
                    hitSlop={8}
                    onPress={() => taskStatusMut.mutate({ id: task.id, status: isDone ? "todo" : "done" })}
                    style={[styles.check, isDone && styles.checkDone]}
                  >
                    {isDone ? <Check color="#ffffff" size={15} strokeWidth={3} /> : null}
                  </Pressable>
                  <View style={styles.rowCopy}>
                    <Text style={[styles.taskTitle, isDone && styles.taskTitleDone]}>{task.title}</Text>
                    {task.description ? <Text style={styles.rowMeta}>{task.description}</Text> : null}
                    {due.text || task.repeat ? (
                      <View style={styles.taskMetaRow}>
                        {due.text ? (
                          <View style={styles.taskMeta}>
                            <CalendarClock color={due.overdue ? colors.danger : colors.textMuted} size={13} strokeWidth={2.1} />
                            <Text style={[styles.taskMetaText, due.overdue && styles.overdue]}>{due.text}</Text>
                          </View>
                        ) : null}
                        {task.repeat ? (
                          <View style={styles.taskMeta}>
                            <Repeat color={colors.textMuted} size={13} strokeWidth={2.1} />
                            <Text style={styles.taskMetaText}>{taskRepeatLabel(task.repeat)}</Text>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                  <Pressable
                    accessibilityLabel={`${task.title} görevini sil`}
                    accessibilityRole="button"
                    disabled={deleteTaskMut.isPending}
                    hitSlop={6}
                    onPress={() => confirmDeleteTask(task)}
                    style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
                  >
                    <Trash2 color={colors.danger} size={16} strokeWidth={2.1} />
                  </Pressable>
                </View>
              );
            })}
          </View>

          <View style={styles.taskForm}>
            <Text style={styles.label}>Yeni görev</Text>
            {taskError ? <Text style={styles.inlineError}>{taskError}</Text> : null}
            <TextInput
              accessibilityLabel="Görev başlığı"
              maxLength={120}
              onChangeText={setTaskTitle}
              placeholder="Ör. 2. kat koridorların temizliği"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              value={taskTitle}
            />
            <TextInput
              accessibilityLabel="Görev açıklaması"
              maxLength={600}
              multiline
              onChangeText={setTaskNote}
              placeholder="Açıklama (isteğe bağlı)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, styles.inputNote]}
              textAlignVertical="top"
              value={taskNote}
            />
            <TextInput
              accessibilityLabel="Son tarih, gün ay yıl"
              keyboardType="numbers-and-punctuation"
              maxLength={10}
              onChangeText={setTaskDate}
              placeholder="Son tarih: GG.AA.YYYY (isteğe bağlı)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, dateInvalid && styles.inputError]}
              value={taskDate}
            />
            <View style={styles.chipWrap}>
              {TASK_REPEATS.map((option) => (
                <Chip key={option.value || "once"} active={taskRepeat === option.value} label={option.label} onPress={() => setTaskRepeat(option.value)} />
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={addTaskMut.isPending}
              onPress={addTask}
              style={({ pressed }) => [styles.addBtn, (pressed || addTaskMut.isPending) && styles.pressed]}
            >
              {addTaskMut.isPending ? <ActivityIndicator color="#fff" size="small" /> : <Plus color="#ffffff" size={18} strokeWidth={2.4} />}
              <Text style={styles.addBtnText}>Görevi ver</Text>
            </Pressable>
          </View>
        </View>

        {/* Bilgiler */}
        <View style={styles.field}>
          <Text style={styles.sectionTitle}>Bilgiler</Text>
          {error ? (
            <View style={styles.errorCard}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}
          <Text style={styles.label}>Ad soyad</Text>
          <TextInput accessibilityLabel="Ad soyad" onChangeText={setFullName} style={styles.input} value={fullName} />
          <Text style={styles.label}>Telefon</Text>
          <View style={styles.phoneRow}>
            <TextInput
              accessibilityLabel="Telefon"
              keyboardType="phone-pad"
              onChangeText={setPhone}
              placeholder="05xx xxx xx xx"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, styles.flex]}
              value={phone}
            />
            {item?.phone ? (
              <Pressable
                accessibilityLabel={`${item.fullName} kişisini ara`}
                accessibilityRole="button"
                onPress={() => void Linking.openURL(`tel:${item.phone.replace(/\s+/g, "")}`).catch(() => undefined)}
                style={({ pressed }) => [styles.callBtn, pressed && styles.pressed]}
              >
                <Phone color={colors.accent} size={18} strokeWidth={2.1} />
              </Pressable>
            ) : null}
          </View>
          <Text style={styles.label}>Görev alanı</Text>
          <TagPicker value={tag} onChange={setTag} />
          <Text style={styles.label}>Unvan (isteğe bağlı)</Text>
          <TextInput
            accessibilityLabel="Unvan"
            maxLength={60}
            onChangeText={setTitle}
            placeholder="Ör. Kat görevlisi, Aşçı, Servis hostesi"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={title}
          />
        </View>

        {item ? <TeacherPagePermissions teacherId={item.userId} teacherName={item.fullName} /> : null}

        {/* Hesap */}
        <View style={styles.field}>
          <Text style={styles.sectionTitle}>Hesap</Text>
          <View style={styles.box}>
            <Pressable
              accessibilityRole="button"
              disabled={resetMut.isPending}
              onPress={() =>
                item &&
                Alert.alert("Şifre sıfırlansın mı?", "Mevcut şifre geçersiz olur ve yeni bir geçici şifre üretilir.", [
                  { text: "Vazgeç", style: "cancel" },
                  { text: "Sıfırla", onPress: () => resetMut.mutate(item.userId) }
                ])
              }
              style={({ pressed }) => [styles.accountRow, pressed && styles.pressed]}
            >
              <KeyRound color={colors.accent} size={18} strokeWidth={2.1} />
              <Text style={[styles.accountText, styles.flex]}>Geçici şifre üret</Text>
              {resetMut.isPending ? <ActivityIndicator color={colors.accent} size="small" /> : <ChevronRight color={colors.textMuted} size={18} strokeWidth={2} />}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={statusMut.isPending}
              onPress={() => {
                if (!item) return;
                if (passive) return statusMut.mutate({ id: item.userId, status: "active" });
                Alert.alert("Hesap pasife alınsın mı?", `${item.fullName} uygulamaya giriş yapamayacak. İstediğinizde yeniden etkinleştirebilirsiniz.`, [
                  { text: "Vazgeç", style: "cancel" },
                  { text: "Pasife al", style: "destructive", onPress: () => statusMut.mutate({ id: item.userId, status: "passive" }) }
                ]);
              }}
              style={({ pressed }) => [styles.accountRow, styles.divider, pressed && styles.pressed]}
            >
              <Text style={[styles.accountText, styles.flex, !passive && { color: colors.danger }]}>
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

/** Yeni personel hesabı; sonunda geçici şifre gösterilir. */
function StaffCreateSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [tag, setTag] = useState<StaffTag>("cleaning");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setFirstName("");
    setLastName("");
    setEmail("");
    setPhone("");
    setTag("cleaning");
    setTitle("");
    setError(null);
  }, [visible]);

  const createMut = useMutation({
    mutationFn: () =>
      api.createStaff({
        email: email.trim().toLowerCase(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim() || undefined,
        tag,
        title: title.trim() || undefined
      }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: staffKeys.list });
      onClose();
      Alert.alert(
        "Personel hesabı açıldı",
        `E-posta: ${result.member.email}\nGeçici şifre: ${result.temporaryPassword}\n\nBu bilgileri personele iletin; ilk girişte yeni şifre belirlemesi istenir.`
      );
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Personel hesabı açılamadı.")
  });

  function submit() {
    if (!firstName.trim() || !lastName.trim()) return setError("Ad ve soyad zorunludur.");
    if (!EMAIL_PATTERN.test(email.trim())) return setError("Geçerli bir e-posta adresi yazın; personel bu adresle giriş yapar.");
    setError(null);
    createMut.mutate();
  }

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
      subtitle="Personel uygulamaya girip görevlerini görür"
      title="Yeni personel"
      visible={visible}
      onClose={onClose}
    >
      <ScrollView bounces={false} contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}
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
          <Text style={styles.label}>E-posta</Text>
          <TextInput
            accessibilityLabel="E-posta"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="personel@okul.k12.tr"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={email}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Telefon (isteğe bağlı)</Text>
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
          <Text style={styles.label}>Görev alanı</Text>
          <TagPicker value={tag} onChange={setTag} />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Unvan (isteğe bağlı)</Text>
          <TextInput
            accessibilityLabel="Unvan"
            maxLength={60}
            onChangeText={setTitle}
            placeholder="Ör. Kat görevlisi, Aşçı, Servis hostesi"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={title}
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
  barBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.18)" },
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
  chipScroll: { flexGrow: 0 },
  chipRow: { gap: 8 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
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
  listCard: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, minHeight: 68 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowTitleLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowTitle: { flexShrink: 1, fontSize: 15.5, fontWeight: "600", color: colors.text },
  rowMeta: { fontSize: 12.5, lineHeight: 17, color: colors.textMuted },
  passiveTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.dangerSoft },
  passiveText: { fontSize: 11, fontWeight: "600", color: colors.danger },
  badge: { paddingHorizontal: 10, minHeight: 26, justifyContent: "center", borderRadius: radius.pill, backgroundColor: accents.amber.bg },
  badgeText: { fontSize: 12, fontWeight: "600", color: accents.amber.fg },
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

  sheetIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  sheetBody: { paddingHorizontal: 20, paddingBottom: 12, gap: 20 },
  sectionHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
  sectionCount: { fontSize: 12.5, fontWeight: "600", color: colors.textMuted },
  field: { gap: 8 },
  fieldRow: { flexDirection: "row", gap: 12 },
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
  inputNote: { minHeight: 64 },
  inputError: { borderColor: colors.danger },
  inlineError: { fontSize: 13, fontWeight: "600", color: colors.danger },
  errorCard: { backgroundColor: colors.dangerSoft, borderRadius: 12, padding: 12 },
  errorText: { color: colors.danger, fontSize: 13, fontWeight: "600" },
  box: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, overflow: "hidden" },
  boxLoading: { paddingVertical: 16 },
  boxEmpty: { fontSize: 13, lineHeight: 18, color: colors.textMuted, padding: 12 },
  taskRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 12, paddingVertical: 12 },
  check: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.surface
  },
  checkDone: { borderColor: colors.success, backgroundColor: colors.success },
  taskTitle: { fontSize: 14.5, lineHeight: 19, fontWeight: "600", color: colors.text },
  taskTitleDone: { color: colors.textMuted, textDecorationLine: "line-through" },
  taskMetaRow: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 2 },
  taskMeta: { flexDirection: "row", alignItems: "center", gap: 4 },
  taskMetaText: { fontSize: 12, fontWeight: "500", color: colors.textMuted },
  overdue: { color: colors.danger, fontWeight: "600" },
  iconBtn: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.dangerSoft },
  taskForm: { gap: 8, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  addBtn: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    backgroundColor: colors.primary
  },
  addBtnText: { fontSize: 14.5, fontWeight: "600", color: "#ffffff" },
  phoneRow: { flexDirection: "row", gap: 8 },
  callBtn: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.surface
  },
  tagGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tagTile: {
    flexGrow: 1,
    flexBasis: "46%",
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background
  },
  tagText: { flex: 1, fontSize: 13.5, fontWeight: "600", color: colors.textSecondary },
  accountRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 12 },
  accountText: { fontSize: 14.5, fontWeight: "600", color: colors.text },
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

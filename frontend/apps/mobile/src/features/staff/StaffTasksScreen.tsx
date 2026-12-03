import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, Repeat } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Alert } from "@/shared/ui/alert";
import { sortTasks, staffKeys, staffRoleLine, taskDueLabel, taskRepeatLabel } from "@/features/staff/staffMeta";
import { api } from "@/shared/api/client";
import type { StaffTask } from "@/shared/api/types";
import { useAuth } from "@/shared/auth/AuthContext";
import { colors, radius } from "@/shared/theme/colors";
import { ErrorState } from "@/shared/ui/ErrorState";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { PageSheet } from "@/shared/ui/PageSheet";
import { SheetStats } from "@/shared/ui/SheetStats";

type Segment = "todo" | "done";

/**
 * Personelin ana ekranı: müdürün verdiği görevler. Görev, solundaki kutuya dokunarak
 * tamamlandı işaretlenir; yanlışlıkla işaretlenen görev aynı yerden geri alınır.
 */
export function StaffTasksScreen() {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const [segment, setSegment] = useState<Segment>("todo");

  const meQ = useQuery({ queryKey: staffKeys.me, queryFn: () => api.staffMe() });
  const tasksQ = useQuery({ queryKey: staffKeys.myTasks, queryFn: () => api.myStaffTasks(), refetchInterval: 60_000 });

  const statusMut = useMutation({
    mutationFn: (payload: { id: string; status: "todo" | "done" }) => api.setMyStaffTaskStatus(payload.id, payload.status),
    // Kutu hemen işaretlenir; kayıt başarısız olursa eski hâline döner.
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: staffKeys.myTasks });
      const previous = queryClient.getQueryData<StaffTask[]>(staffKeys.myTasks);
      queryClient.setQueryData<StaffTask[]>(staffKeys.myTasks, (current) =>
        current?.map((task) =>
          task.id === payload.id
            ? { ...task, status: payload.status, completedAt: payload.status === "done" ? new Date().toISOString() : undefined }
            : task
        )
      );
      return { previous };
    },
    onError: (error, _payload, context) => {
      if (context?.previous) queryClient.setQueryData(staffKeys.myTasks, context.previous);
      Alert.alert("Kaydedilemedi", error instanceof Error ? error.message : "Görev durumu kaydedilemedi.");
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: staffKeys.myTasks })
  });

  const tasks = useMemo(() => sortTasks(tasksQ.data ?? []), [tasksQ.data]);
  const todo = tasks.filter((task) => task.status === "todo");
  const done = tasks.filter((task) => task.status === "done");
  const overdue = todo.filter((task) => taskDueLabel(task).overdue).length;
  const today = todo.filter((task) => taskDueLabel(task).text === "Bugün").length;
  const visible = segment === "todo" ? todo : done;
  const firstName = (session?.principal.name ?? "").trim().split(/\s+/)[0];

  return (
    <PageSheet
      header={
        <SheetStats
          items={[
            { label: "Yapılacak", value: todo.length, alert: overdue > 0 },
            { label: "Bugün", value: today },
            { label: "Tamamlanan", value: done.length }
          ]}
        />
      }
      refreshing={tasksQ.isRefetching}
      subtitle={meQ.data ? staffRoleLine(meQ.data) : undefined}
      title={firstName ? `Merhaba, ${firstName}` : "Görevlerim"}
      onRefresh={() => {
        void tasksQ.refetch();
        void meQ.refetch();
      }}
    >
      <View accessibilityRole="tablist" style={styles.segments}>
        {(
          [
            { key: "todo", label: `Yapılacak · ${todo.length}` },
            { key: "done", label: `Tamamlanan · ${done.length}` }
          ] as const
        ).map((item) => {
          const active = segment === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setSegment(item.key)}
              style={[styles.segment, active && styles.segmentActive]}
            >
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {tasksQ.isLoading ? (
        <LoadingBlock />
      ) : tasksQ.isError ? (
        <ErrorState message={tasksQ.error.message} onRetry={() => void tasksQ.refetch()} />
      ) : visible.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{segment === "todo" ? "Bekleyen göreviniz yok" : "Henüz tamamlanan görev yok"}</Text>
          <Text style={styles.emptyText}>
            {segment === "todo"
              ? "Okul müdürünüz yeni bir görev verdiğinde burada görünür."
              : "Tamamladığınız görevler burada listelenir."}
          </Text>
        </View>
      ) : (
        visible.map((task) => {
          const due = taskDueLabel(task);
          const isDone = task.status === "done";
          return (
            <View key={task.id} style={[styles.card, isDone && styles.cardDone]}>
              <Pressable
                accessibilityLabel={isDone ? `${task.title}, tamamlandı. Geri almak için dokunun` : `${task.title}, tamamlandı olarak işaretle`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isDone }}
                hitSlop={8}
                onPress={() => statusMut.mutate({ id: task.id, status: isDone ? "todo" : "done" })}
                style={[styles.check, isDone && styles.checkDone]}
              >
                {isDone ? <Check color="#ffffff" size={18} strokeWidth={3} /> : null}
              </Pressable>
              <View style={styles.copy}>
                <Text style={[styles.title, isDone && styles.titleDone]}>{task.title}</Text>
                {task.description ? <Text style={styles.description}>{task.description}</Text> : null}
                {due.text || task.repeat ? (
                  <View style={styles.metaRow}>
                    {due.text ? (
                      <View style={styles.meta}>
                        <CalendarClock color={due.overdue ? colors.danger : colors.textMuted} size={14} strokeWidth={2.1} />
                        <Text style={[styles.metaText, due.overdue && styles.metaOverdue]}>{due.text}</Text>
                      </View>
                    ) : null}
                    {task.repeat ? (
                      <View style={styles.meta}>
                        <Repeat color={colors.textMuted} size={14} strokeWidth={2.1} />
                        <Text style={styles.metaText}>{taskRepeatLabel(task.repeat)}</Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>
          );
        })
      )}
    </PageSheet>
  );
}

const styles = StyleSheet.create({
  segments: { flexDirection: "row", gap: 4, padding: 4, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  segment: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.md },
  segmentActive: { backgroundColor: colors.primary },
  segmentText: { fontSize: 13.5, fontWeight: "600", color: colors.textSecondary },
  segmentTextActive: { color: "#ffffff" },
  card: {
    flexDirection: "row",
    gap: 14,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  cardDone: { backgroundColor: colors.surfaceAlt },
  check: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.surface
  },
  checkDone: { borderColor: colors.success, backgroundColor: colors.success },
  copy: { flex: 1, minWidth: 0, gap: 4 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: "600", color: colors.text },
  titleDone: { color: colors.textMuted, textDecorationLine: "line-through" },
  description: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 2 },
  meta: { flexDirection: "row", alignItems: "center", gap: 5 },
  metaText: { fontSize: 12.5, fontWeight: "500", color: colors.textMuted },
  metaOverdue: { color: colors.danger, fontWeight: "600" },
  empty: {
    alignItems: "center",
    gap: 6,
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface
  },
  emptyTitle: { fontSize: 16, fontWeight: "600", color: colors.text, textAlign: "center" },
  emptyText: { fontSize: 13.5, lineHeight: 19, color: colors.textMuted, textAlign: "center" }
});

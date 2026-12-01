import { describe, expect, it } from "vitest";
import type { Lesson, StudentHomeworkItem } from "@/shared/api/types";
import {
  countBySegment,
  daysUntil,
  dueRelativeLabel,
  focusLessonId,
  itemsForSegment,
  lessonMoment,
  parseIsoDate,
  parseScoreInput,
  parseTurkishDateInput,
  rosterStatusLabel,
  teacherClassOptions,
  toIsoDate
} from "./homeworkUtils";

function item(id: string, status: StudentHomeworkItem["status"], dueDate: string, submittedAt?: string): StudentHomeworkItem {
  return {
    assignment: {
      id,
      classId: "c1",
      course: "Matematik",
      title: id,
      description: "",
      dueDate,
      createdBy: "t1",
      createdAt: "",
      updatedAt: "",
      submissionCount: 0,
      gradedCount: 0,
      studentCount: 0
    },
    status,
    submission: submittedAt
      ? { id: `s-${id}`, assignmentId: id, studentId: "st", content: "x", submittedAt, late: false }
      : undefined
  };
}

function lesson(id: string, classId: string, className: string, subjectName: string, startTime = "09:00", endTime = "09:40"): Lesson {
  return {
    id,
    scheduleId: "s",
    classId,
    className,
    teacherId: "t",
    teacherName: "T",
    subjectId: subjectName,
    subjectName,
    dayOfWeek: 1,
    startTime,
    endTime,
    startsAt: "",
    endsAt: "",
    room: ""
  };
}

describe("homework segments", () => {
  const items = [
    item("a", "pending", "2026-12-02"),
    item("b", "overdue", "2026-11-26"),
    item("c", "graded", "2026-11-23", "2026-11-22T10:00:00+03:00"),
    item("d", "submitted", "2026-11-25", "2026-11-24T10:00:00+03:00")
  ];

  it("counts pending and overdue as todo", () => {
    expect(countBySegment(items)).toEqual({ todo: 2, submitted: 1, graded: 1 });
  });

  it("orders todo by nearest due date first", () => {
    expect(itemsForSegment(items, "todo").map((i) => i.assignment.id)).toEqual(["b", "a"]);
  });

  it("labels missing roster entries as not submitted", () => {
    expect(rosterStatusLabel("overdue")).toBe("Teslim etmedi");
    expect(rosterStatusLabel("pending")).toBe("Teslim etmedi");
    expect(rosterStatusLabel("submitted")).toBe("Teslim etti");
  });
});

describe("due dates", () => {
  const now = new Date(2026, 10, 27, 15, 30);

  it("parses ISO dates as local days and rejects impossible ones", () => {
    expect(toIsoDate(parseIsoDate("2026-12-02")!)).toBe("2026-12-02");
    expect(parseIsoDate("2026-02-31")).toBeNull();
    expect(parseIsoDate("yarın")).toBeNull();
  });

  it("computes relative labels", () => {
    expect(daysUntil("2026-12-02", now)).toBe(5);
    expect(dueRelativeLabel("2026-11-27", now)).toBe("Bugün");
    expect(dueRelativeLabel("2026-11-28", now)).toBe("Yarın");
    expect(dueRelativeLabel("2026-12-02", now)).toBe("5 gün kaldı");
    expect(dueRelativeLabel("2026-11-26", now)).toBe("1 gün gecikti");
  });

  it("parses Turkish date input", () => {
    expect(parseTurkishDateInput("02.12.2026")).toBe("2026-12-02");
    expect(parseTurkishDateInput("2/12/2026")).toBe("2026-12-02");
    expect(parseTurkishDateInput("31.02.2026")).toBeNull();
    expect(parseTurkishDateInput("2026-12-02")).toBeNull();
  });
});

describe("score input", () => {
  it("treats empty as no score", () => {
    expect(parseScoreInput("  ")).toEqual({ ok: true, value: null });
  });

  it("accepts 0-100 with comma decimals", () => {
    expect(parseScoreInput("0")).toEqual({ ok: true, value: 0 });
    expect(parseScoreInput("100")).toEqual({ ok: true, value: 100 });
    expect(parseScoreInput("87,5")).toEqual({ ok: true, value: 87.5 });
  });

  it("rejects out of range and non-numeric", () => {
    expect(parseScoreInput("101").ok).toBe(false);
    expect(parseScoreInput("-5").ok).toBe(false);
    expect(parseScoreInput("iyi").ok).toBe(false);
  });
});

describe("teacher classes and lesson focus", () => {
  it("derives unique classes with their courses", () => {
    const options = teacherClassOptions([
      lesson("1", "c6", "6/B", "Matematik"),
      lesson("2", "c5", "5/A", "Matematik"),
      lesson("3", "c5", "5/A", "Geometri"),
      lesson("4", "c5", "5/A", "Matematik")
    ]);
    expect(options).toEqual([
      { classId: "c5", className: "5/A", courses: ["Matematik", "Geometri"] },
      { classId: "c6", className: "6/B", courses: ["Matematik"] }
    ]);
  });

  it("highlights the running lesson, otherwise the next one", () => {
    const today = [lesson("1", "c", "5/A", "Mat", "09:00", "09:40"), lesson("2", "c", "5/A", "Tr", "10:00", "10:40")];
    expect(lessonMoment(today[0], new Date(2026, 10, 27, 9, 10))).toBe("current");
    expect(focusLessonId(today, new Date(2026, 10, 27, 9, 10))).toBe("1");
    expect(focusLessonId(today, new Date(2026, 10, 27, 9, 45))).toBe("2");
    expect(focusLessonId(today, new Date(2026, 10, 27, 11, 0))).toBeNull();
  });
});

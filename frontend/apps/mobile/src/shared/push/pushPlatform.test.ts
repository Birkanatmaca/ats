import { describe, expect, it } from "vitest";
import { canRegisterPushOnPlatform } from "./pushPlatform";
import { parsePushData, resolvePushRoute } from "./pushNavigation";

describe("pushPlatform", () => {
  it("disables push on web", () => {
    expect(canRegisterPushOnPlatform("web", true)).toBe(false);
  });

  it("requires physical device on native", () => {
    expect(canRegisterPushOnPlatform("ios", false)).toBe(false);
    expect(canRegisterPushOnPlatform("ios", true)).toBe(true);
  });
});

describe("pushNavigation", () => {
  it("routes guardian attendance push", () => {
    expect(resolvePushRoute("guardian", { category: "attendance" })).toBe("/(app)/guardian/attendance");
  });

  it("keeps student pushes inside the student shell", () => {
    expect(resolvePushRoute("student", { category: "homework" })).toBe("/(app)/student/homework");
    expect(resolvePushRoute("student", { category: "attendance" })).toBe("/(app)/student/attendance");
    expect(resolvePushRoute("student", { category: "support" })).toBe("/(app)/student/notifications");
    expect(resolvePushRoute("student", { category: "billing" })).toBe("/(app)/student/notifications");
  });

  it("routes homework pushes for guardian and teacher", () => {
    expect(resolvePushRoute("guardian", { category: "homework" })).toBe("/(app)/guardian/homework");
    expect(resolvePushRoute("teacher", { category: "homework" })).toBe("/(app)/teacher/(tabs)/homework");
  });

  it("routes guidance payloads to role-safe screens", () => {
    expect(resolvePushRoute("guidance", { category: "guidance", caseId: "case-1" })).toBe(
      "/(app)/guidance/cases/case-1"
    );
    expect(resolvePushRoute("principal", { category: "guidance", caseId: "case-1" })).toBe(
      "/(app)/principal/guidance-cases"
    );
  });

  it("parses push payload", () => {
    expect(parsePushData({ category: "support", ticketId: "t-1", caseId: "case-1" })).toEqual({
      category: "support",
      ticketId: "t-1",
      caseId: "case-1"
    });
  });
});

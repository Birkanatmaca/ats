import { describe, expect, it } from "vitest";
import { PUSH_CATEGORIES, notificationTopic, pushCategoriesForRole } from "./pushCategories";

describe("pushCategories", () => {
  it("maps backend notification kinds to topics", () => {
    expect(notificationTopic("attendance_absence:s-1:st-1")).toBe("attendance");
    expect(notificationTopic("principal_attendance_pending:2026-12-02:u-1")).toBe("attendance");
    expect(notificationTopic("announcement:a-1:u-1")).toBe("announcements");
    expect(notificationTopic("support_ticket:t-1")).toBe("support");
    expect(notificationTopic("guidance_plan:p-1:u-1")).toBe("guidance");
    expect(notificationTopic("schedule_publish:tenant:1")).toBe("schedule");
    expect(notificationTopic("billing_overdue:2026-12-02:i-1:u-1")).toBe("billing");
    expect(notificationTopic("transport:r-1:u-1")).toBe("transport");
    expect(notificationTopic("something_else")).toBe("general");
  });

  it("shows only the categories a role can receive", () => {
    expect(pushCategoriesForRole("student").map((item) => item.key)).toEqual(["attendance", "announcements", "schedule"]);
    expect(pushCategoriesForRole("teacher").map((item) => item.key)).not.toContain("billing");
    expect(pushCategoriesForRole("principal")).toHaveLength(PUSH_CATEGORIES.length);
  });
});

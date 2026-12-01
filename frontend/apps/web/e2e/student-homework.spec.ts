import { expect, test, type Page } from "@playwright/test";

// Demo (bellek içi) backend hesapları: bkz. TEST_CREDENTIALS.txt
const teacher = { email: "ogretmen@atlas.k12.tr", password: "OtsOgretmen!2026" };
const student = { email: "ogrenci@atlas.k12.tr", password: "OtsOgrenci!2026" };
const guardian = { email: "veli@atlas.k12.tr", password: "OtsVeli!2026" };

async function login(page: Page, account: { email: string; password: string }) {
  await page.goto("/login");
  await page.fill('input[autocomplete="email"]', account.email);
  await page.fill('input[autocomplete="current-password"]', account.password);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/dashboard/);
}

test("ödev döngüsü: öğretmen verir, öğrenci teslim eder, öğretmen değerlendirir, veli görür", async ({ browser }) => {
  const title = `E2E ödevi ${Date.now()}`;

  const teacherPage = await (await browser.newContext()).newPage();
  await login(teacherPage, teacher);
  await teacherPage.goto("/dashboard/homework");
  await teacherPage.getByRole("button", { name: "Yeni ödev" }).click();
  await teacherPage.getByLabel("Başlık").fill(title);
  await teacherPage.getByLabel("Açıklama").fill("Uçtan uca test ödevi.");
  await teacherPage.getByRole("button", { name: "Yayınla" }).click();
  await expect(teacherPage.locator(".hw-alert--success")).toContainText(title);

  const studentPage = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await login(studentPage, student);
  await expect(studentPage).toHaveURL(/\/dashboard\/today/);
  await studentPage.locator(".st-bottom-nav").getByRole("link", { name: "Ödevler" }).click();
  await studentPage.locator(".st-hw-card", { hasText: title }).click();
  await studentPage.getByLabel("Çalışman").fill("Öğrencinin test teslimi.");
  await studentPage.getByRole("button", { name: "Teslim et" }).click();
  await expect(studentPage.locator(".st-alert--success")).toContainText("teslim edildi");

  await teacherPage.reload();
  await teacherPage.locator(".hw-card", { hasText: title }).click();
  await teacherPage.locator(".hw-roster__row", { hasText: "Efe Demir" }).click();
  await teacherPage.getByLabel("Puan (0–100)").fill("95");
  await teacherPage.getByLabel("Geri bildirim").fill("Eline sağlık.");
  await teacherPage.getByRole("button", { name: "Değerlendirmeyi kaydet" }).click();
  await expect(teacherPage.locator(".hw-roster__row", { hasText: "Efe Demir" }).locator(".hw-pill--graded")).toBeVisible();

  const guardianPage = await (await browser.newContext()).newPage();
  await login(guardianPage, guardian);
  await guardianPage.goto("/dashboard/homework");
  const card = guardianPage.locator(".hw-guardian-card", { hasText: title });
  await expect(card.locator(".hw-score")).toHaveText("95");
  await expect(card).toContainText("Eline sağlık.");
});

test("öğrenci personel sayfalarına giremez", async ({ page }) => {
  await login(page, student);
  await page.goto("/dashboard/students");
  await expect(page.getByRole("heading", { name: "Erişim reddedildi" })).toBeVisible();
  await expect(page.getByText("Öğrenci", { exact: true })).toBeVisible();
});

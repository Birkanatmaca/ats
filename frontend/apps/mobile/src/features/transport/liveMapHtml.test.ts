import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LIVE_MAP_SCRIPT, liveMapHtml } from "./liveMapHtml";

const appsDir = resolve(__dirname, "../../../..");

describe("liveMapHtml", () => {
  it("satır içi betiğin özeti iki uygulamanın içerik güvenlik politikasında izinli", () => {
    const hash = `'sha256-${createHash("sha256").update(LIVE_MAP_SCRIPT).digest("base64")}'`;
    for (const app of ["web", "mobile"]) {
      const nginx = readFileSync(resolve(appsDir, app, "nginx.conf"), "utf8");
      // Başarısızsa: nginx.conf dosyalarındaki sha256 değerini yukarıdaki `hash` ile değiştirin.
      expect(nginx, `${app}/nginx.conf beklenen özet: ${hash}`).toContain(hash);
    }
  });

  it("web panelindeki kopya ile aynı", () => {
    const strip = (source: string) => source.slice(source.indexOf("export type LiveMapVehicle"));
    const mobile = readFileSync(resolve(__dirname, "liveMapHtml.ts"), "utf8");
    const web = readFileSync(resolve(appsDir, "web/src/role-dashboard/components/liveMapHtml.ts"), "utf8");
    expect(strip(web)).toBe(strip(mobile));
  });

  it("ayarlar betiğe gömülmez ve veri bloğunu kapatamaz", () => {
    const html = liveMapHtml({ tileUrl: "https://ornek.test/{z}/{x}/{y}.png", attribution: "</script><script>alert(1)</script>" });
    expect(html).toContain(`<script>${LIVE_MAP_SCRIPT}</script>`);
    expect(html).not.toContain("<script>alert(1)");
    expect(html.match(/<script>/g)).toHaveLength(1);
  });
});

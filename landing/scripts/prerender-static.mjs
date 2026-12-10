/**
 * Build sonrası her sayfa için statik HTML üretir.
 *
 * Sayfalar elle yazılmış özetlerle değil, uygulamanın kendi React bileşenleriyle çizilir
 * (src/entry-server.tsx). Böylece arama motorları JavaScript çalıştırmadan ziyaretçinin gördüğü
 * içeriğin, başlığın, açıklamanın ve yapılandırılmış verinin aynısını okur.
 *
 * Önce `vite build --ssr src/entry-server.tsx --outDir dist-ssr` çalışmış olmalıdır (npm run build yapar).
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const landingRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = join(landingRoot, "dist");
const ssrDir = join(landingRoot, "dist-ssr");
const baseUrl = (process.env.VITE_LANDING_URL || process.env.LANDING_URL || "https://ogtasis.com").trim().replace(/\/+$/, "");

if (!existsSync(join(distDir, "index.html"))) fail("dist/index.html bulunamadı. Önce vite build çalıştırın.");
if (!existsSync(join(ssrDir, "entry-server.js"))) fail("dist-ssr/entry-server.js bulunamadı. Önce SSR derlemesini çalıştırın.");

const template = readFileSync(join(distDir, "index.html"), "utf8");
const { render, prerenderPaths } = await import(pathToFileURL(join(ssrDir, "entry-server.js")).href);

let written = 0;
for (const path of prerenderPaths) {
  const { html, seo } = await render(path);
  if (!seo) fail(`${path}: sayfa başlık bilgisi (PageSeo) üretmedi.`);
  if (!seo.description?.trim()) fail(`${path}: açıklama (description) boş.`);
  if (visibleText(html).length < 400) fail(`${path}: ön-oluşturulan içerik çok kısa; sayfa sunucuda çizilemiyor olabilir.`);
  const outPath = join(distDir, path === "/" ? "index.html" : `${path.replace(/^\/+|\/+$/g, "")}/index.html`);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, injectPage(template, { ...seo, path, bodyHtml: html }), "utf8");
  written += 1;
}

// 404: nginx bilinmeyen adreslerde bu dosyayı 404 durum koduyla sunar.
const missing = await render("/bulunamayan-sayfa");
const notFound = injectPage(template, {
  title: "Sayfa bulunamadı | OGTA",
  description: "Aradığınız sayfa bulunamadı.",
  keywords: "",
  path: "/404",
  structuredData: null,
  bodyHtml: missing.html
})
  .replace(/<meta name="robots" content="[^"]*"\s*\/?>/, '<meta name="robots" content="noindex, follow" />')
  .replace(/<link rel="canonical" href="[^"]*"\s*\/?>\s*/, "")
  .replace(/<link rel="alternate" hreflang="[^"]*" href="[^"]*"\s*\/?>\s*/g, "");
writeFileSync(join(distDir, "404.html"), notFound, "utf8");

rmSync(ssrDir, { recursive: true, force: true });
console.log(`prerender-static: ${written} sayfa + 404.html yazıldı (${baseUrl})`);

function injectPage(source, page) {
  const canonical = page.path === "/" ? `${baseUrl}/` : `${baseUrl}${page.path}`;
  let html = source;
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(page.title)}</title>`);
  html = setMeta(html, "name", "description", page.description);
  html = setMeta(html, "name", "keywords", page.keywords ?? "");
  html = setMeta(html, "property", "og:title", page.title);
  html = setMeta(html, "property", "og:description", page.description);
  html = setMeta(html, "property", "og:url", canonical);
  html = setMeta(html, "property", "og:type", page.ogType ?? "website");
  html = setMeta(html, "name", "twitter:title", page.title);
  html = setMeta(html, "name", "twitter:description", page.description);
  html = html.replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${escapeHtml(canonical)}" />`);
  html = html.replace(/(<link rel="alternate" hreflang="[^"]*" href=")[^"]*(")/g, `$1${escapeHtml(canonical)}$2`);

  // Şablondaki genel yapılandırılmış veri, sayfanın kendi verisiyle (SSS, kırıntı, çözüm sayfası…) değiştirilir.
  // Kimlik, tarayıcıda PageSeo'nun güncellediği etiketle aynıdır; böylece çift kayıt oluşmaz.
  const jsonLd = page.structuredData
    ? `<script type="application/ld+json" id="ogta-seo-jsonld">${JSON.stringify(page.structuredData).replace(/</g, "\\u003c")}</script>`
    : "";
  const before = html;
  html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () => jsonLd);
  if (html === before) fail("Şablonda yapılandırılmış veri bloğu bulunamadı.");

  const withBody = html.replace(/<div id="root"><\/div>/, () => `<div id="root" data-prerender="true">${page.bodyHtml}</div>`);
  if (withBody === html) fail("Şablonda <div id=\"root\"></div> bulunamadı.");
  return withBody;
}

/** Etiket tek satırda da, birkaç satıra bölünmüş de olsa içeriğini değiştirir. */
function setMeta(html, attr, key, content) {
  const pattern = new RegExp(`<meta\\s+${attr}="${key}"\\s+content="[^"]*"\\s*/?>`);
  if (!pattern.test(html)) fail(`Şablonda <meta ${attr}="${key}"> bulunamadı.`);
  return html.replace(pattern, () => `<meta ${attr}="${key}" content="${escapeHtml(content)}" />`);
}

function visibleText(html) {
  return html.replace(/<(script|style)[\s\S]*?<\/\1>|<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function escapeHtml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function fail(message) {
  console.error(`prerender-static: ${message}`);
  process.exit(1);
}

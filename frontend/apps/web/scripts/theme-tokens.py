"""CSS'teki sabit renkleri tema değişkenlerine bağlar ve açık/koyu değer dosyasını üretir.
Metin rengi ile yüzey rengi ayrı ele alınır: aynı hex metinde açılır, yüzeyde koyulaşır."""
import re, sys, pathlib

def many(keys, val): return {k: val for k in keys.split()}
SURFACE = {}
SURFACE.update(many("ffffff", "#292929"))
SURFACE.update(many("fdfdfd fcfcfc fafafa", "#2e2e2e"))
SURFACE.update(many("f7f7f7 f5f5f5", "#1f1f1f"))
SURFACE.update(many("f0f0f0 ebebeb", "#333333"))
SURFACE.update(many("e0e0e0 dbdbdb d6d6d6", "#3d3d3d"))
SURFACE.update(many("d1d1d1 c7c7c7", "#525252"))
SURFACE.update(many("e8ebfa f3f4fd f5f6ff", "#2f3050"))
SURFACE.update(many("dce0fa", "#3a3b66"))
SURFACE.update(many("c5cbfa aab1fa", "#4f52b2"))
SURFACE.update(many("ecfdf5 f0fdf4 dcfce7 d1fae5 f0fdfa ccfbf1 effaf7 f2fbf6 e8f7f4 e7f7f4 eef8f3 e3f3eb f8fdfa", "rgba(16, 185, 129, 0.14)"))
SURFACE.update(many("bbf7d0 a7f3d0 86efac b7e0cc", "rgba(16, 185, 129, 0.4)"))
SURFACE.update(many("fffbeb fef3c7 fff7ed ffedd5 fff8e8 fffaf2 fff7df fffefb fdfbf7", "rgba(245, 158, 11, 0.14)"))
SURFACE.update(many("fde68a fed7aa fcd34d fde3a8", "rgba(245, 158, 11, 0.4)"))
SURFACE.update(many("fef2f2 fff1f2 ffe4e6 fee2e2 fff5f5 fde8e3 fff7f6 fefbfb fdf5f6", "rgba(239, 68, 68, 0.14)"))
SURFACE.update(many("fecaca fecdd3 fca5a5 fda4af", "rgba(239, 68, 68, 0.4)"))
SURFACE.update(many("f0f9ff e0f2fe ecfeff", "rgba(14, 165, 233, 0.14)"))
SURFACE.update(many("bae6fd a5f3fc", "rgba(14, 165, 233, 0.4)"))
SURFACE.update(many("fdf2f9 fce7f3 fdf4fa fef7fc", "rgba(214, 64, 159, 0.14)"))
SURFACE.update(many("fbcfe8 f5b5dc", "rgba(214, 64, 159, 0.4)"))
SURFACE.update(many("fff1ec", "rgba(255, 122, 89, 0.16)"))
TEXT = {}
TEXT.update(many("242424", "#f5f5f5")); TEXT.update(many("2e2e2e", "#ebebeb")); TEXT.update(many("424242", "#d6d6d6"))
TEXT.update(many("525252", "#c2c2c2")); TEXT.update(many("616161", "#adadad")); TEXT.update(many("8a8a8a", "#8f8f8f"))
TEXT.update(many("5b5fc7", "#8f94f2")); TEXT.update(many("4f52b2", "#9ea3f7")); TEXT.update(many("444791 3d3e78", "#c5cbfa"))
TEXT.update(many("047857 0f9f76", "#6ee7b7")); TEXT.update(many("059669 0f8b68 0a7d5c 0e7a6a 17614f", "#34d399")); TEXT.update(many("065f46 166534 15803d", "#86efac"))
TEXT.update(many("0f766e 0d9488 0e6d63 14927f", "#5eead4"))
TEXT.update(many("b45309 d97706 c27803 c76f0a d98214 c97a06 a16207 8a5a09", "#fbbf24")); TEXT.update(many("92400e", "#fcd34d")); TEXT.update(many("9a3412 c2410c", "#fdba74"))
TEXT.update(many("be123c 9f1239 e11d48", "#fda4af")); TEXT.update(many("b91c1c b42318 991b1b dc2626 812c2b c24138 dc3545", "#fca5a5"))
TEXT.update(many("075985 0369a1", "#7dd3fc")); TEXT.update(many("0284c7", "#38bdf8")); TEXT.update(many("0e7490 0891b2 155e75", "#67e8f9"))
TEXT.update(many("be2e8a 9d1f70 be185d", "#f5b5dc")); TEXT.update(many("d6409f", "#ec8cc6")); TEXT.update(many("e8552f", "#ff9475"))

TEXT_PROPS = {"color", "fill", "stroke", "caret-color", "-webkit-text-fill-color", "text-decoration-color"}
TEXT_HINT = re.compile(r"ink|muted|text|faint|-color$|accent-deep|accent-mid|tone", re.I)
hex_re = re.compile(r"#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b")
prop_re = re.compile(r"^\s*([-a-zA-Z0-9_]+)\s*:")
used = {}

def category(prop):
    if prop in TEXT_PROPS: return "tx"
    if prop.startswith("--") and TEXT_HINT.search(prop): return "tx"
    return "sf"

inline_re = re.compile(r"([-a-zA-Z0-9_]+)(\s*:\s*)([^;{}]+)")
def sub_for(cat):
    def sub(mm):
        h = mm.group(1).lower()
        if len(h) == 3: h = "".join(c * 2 for c in h)
        table = TEXT if cat == "tx" else SURFACE
        return f"var(--{cat}-{h})" if h in table else mm.group(0)
    return sub

def convert(text):
    out, prop = [], None
    for line in text.split("\n"):
        # Tek satırlık kural: .a { color: #fff; background: #000; }
        if "{" in line and "}" in line:
            head, _, body = line.partition("{")
            body = inline_re.sub(lambda m: m.group(1) + m.group(2) + hex_re.sub(sub_for(category(m.group(1))), m.group(3)), body)
            out.append(head + "{" + body); continue
        m = prop_re.match(line)
        if m and "{" not in line.split(":")[0]: prop = m.group(1)
        if prop and "{" not in line:
            cat = category(prop)
            def sub(mm, cat=cat):
                h = mm.group(1).lower()
                if len(h) == 3: h = "".join(c * 2 for c in h)
                table = TEXT if cat == "tx" else SURFACE
                if h not in table: return mm.group(0)
                name = f"--{cat}-{h}"
                used[name] = ("#" + h, table[h])
                return f"var({name})"
            line = hex_re.sub(sub, line)
        if ";" in line or "}" in line: prop = None
        out.append(line)
    return "\n".join(out)

root, out_file = sys.argv[1], sys.argv[2]
n = 0
for path in pathlib.Path(root).rglob("*.css"):
    if path.name in ("theme.css", "theme-colors.css"): continue
    t = path.read_text(encoding="utf-8"); o = convert(t)
    if o != t: path.write_text(o, encoding="utf-8"); n += 1
# Değişken listesi her zaman dosyalardaki gerçek kullanımdan üretilir (betik tekrar çalıştırılabilir).
for path in pathlib.Path(root).rglob("*.css"):
    if path.name == "theme-colors.css": continue
    for cat, h in re.findall(r"var\(--(sf|tx)-([0-9a-f]{6})\)", path.read_text(encoding="utf-8")):
        table = TEXT if cat == "tx" else SURFACE
        if h in table: used[f"--{cat}-{h}"] = ("#" + h, table[h])
names = sorted(used)
light = "\n".join(f"  {k}: {used[k][0]};" for k in names)
dark = "\n".join(f"  {k}: {used[k][1]};" for k in names)
pathlib.Path(out_file).write_text(
 "/* OTOMATİK ÜRETİLDİ — renk anahtarlı tema değişkenleri.\n"
 "   --sf-* yüzey/çerçeve, --tx-* metin/ikon rengidir; ad, açık temadaki özgün renktir.\n"
 "   Yeni stillerde bunlar yerine theme.css içindeki --og-* belirteçlerini kullanın. */\n"
 f":root {{\n{light}\n}}\n\n:root[data-theme=\"dark\"] {{\n{dark}\n}}\n", encoding="utf-8")
print(n, "dosya,", len(names), "değişken")

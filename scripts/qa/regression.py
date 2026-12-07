"""OGTA uçtan uca regresyon kontrolü (rol bazlı).

YALNIZCA yerel/test ortamında çalıştırın: kayıt oluşturur ve değiştirir (duyuru, öğrenci, yoklama,
ödev denemesi, servis seferi). Önce deploy/staging/demo-accounts.sql ve demo-seed.py yüklenmiş olmalı.

    python -X utf8 scripts/qa/regression.py            # http://localhost:8080
    OGTA_API=https://test.example.com python -X utf8 scripts/qa/regression.py
"""
import os
import json, urllib.request, urllib.error, datetime as dt

BASE = os.environ.get("OGTA_API", "http://localhost:8080").rstrip("/") + "/api/v1"
PW = "Par0la.123"
R = []


def req(m, p, b=None, t=None, h=None):
    hd = {"Content-Type": "application/json"}
    if t:
        hd["Authorization"] = "Bearer " + t
    hd.update(h or {})
    d = json.dumps(b).encode() if b is not None else (b"{}" if m in ("POST", "PATCH", "PUT") else None)
    r = urllib.request.Request(BASE + p, data=d, method=m, headers=hd)
    try:
        with urllib.request.urlopen(r, timeout=30) as x:
            raw = x.read()
            if "json" in x.headers.get("Content-Type", ""):
                return x.status, json.loads(raw).get("data")
            return x.status, raw
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, raw[:200]


def check(name, ok, info=""):
    R.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  -> " + str(info)[:300]))


def login(email, pw=PW, portal=None):
    b = {"email": email, "password": pw}
    if portal:
        b["portal"] = portal
    c, d = req("POST", "/auth/login", b)
    return d["accessToken"] if c == 200 else None


M = login("mudur@demo.com"); T = login("ogretmen@demo.com"); V = login("veli@demo.com"); S = login("ogrenci@demo.com")
G = login("rehberlik@demo.com"); P = login("personel@demo.com"); D = login("sofor@demo.com")
check("tüm demo rolleri giriş yapabiliyor", all([M, T, V, S, G, P, D]))
c, d = req("POST", "/auth/login", {"email": "superadmin@ots.local", "password": "OtsAdmin!2026", "portal": "admin"})
check("süper admin giriş (admin portalı)", c == 200, (c, d))

roster = req("GET", "/principal/school/roster", t=M)[1]
cls = {c["name"]: c["id"] for c in roster["classes"]}
EFE = req("GET", "/student/me", t=S)[1]["studentId"]
other = [s for s in roster["students"] if s["classId"] == cls["5/A"] and s["id"] != EFE][0]

# 1 öğrenci düzenleme + sınıf değişimi
c, d = req("PATCH", f"/students/{other['id']}", {"firstName": other.get("firstName") or "Defne", "lastName": other.get("lastName") or "Yılmaz",
                                                 "classId": cls["5/A"], "schoolNumber": other["schoolNumber"], "status": "active"}, t=M)
check("öğrenci düzenleme (aynı sınıf) 200", c == 200, (c, d))
c, d = req("PATCH", f"/students/{other['id']}", {"classId": cls["5/B"]}, t=M); check("sınıf değiştirme 5/A→5/B", c == 200, (c, d))
c, d = req("PATCH", f"/students/{other['id']}", {"classId": cls["5/A"]}, t=M); check("sınıf geri alma 5/B→5/A", c == 200, (c, d))
c, d = req("POST", "/students", {"firstName": "Test", "lastName": "Gelecek", "schoolNumber": "RG-1", "birthDate": "2030-01-01", "classId": cls["5/A"]}, t=M)
check("gelecek doğum tarihi reddediliyor (400)", c == 400, (c, d))

# 2 rolsüz kullanıcı güncellemesi
users = req("GET", "/principal/users", t=M)[1]
tu = [u for u in users if u["email"] == "turkce@demo.com"][0]
c, d = req("PATCH", f"/principal/users/{tu['id']}", {"email": tu["email"], "fullName": tu["fullName"], "status": "active"}, t=M)
check("rolsüz güncelleme rolü korur", c == 200 and d.get("role") == "teacher", (c, d))

# 3 öğretmen haftalık saat + eski kopya hesaplar
teachers = req("GET", "/teachers", t=M)[1]
tt = [x for x in teachers if x["fullName"] == "Murat Aksoy"][0]
c, d = req("PATCH", f"/teachers/{tt['id']}", {"weeklyLessonHours": 22, "fullName": "Murat Aksoy"}, t=M)
check("öğretmen haftalık saat kaydediliyor", c == 200 and d.get("weeklyLessonHours") == 22, (c, d))
tl = req("GET", "/principal/teachers", t=M)[1]
check("öğretmen listesinde eski kopya hesap yok", not any(u["email"] == "ayse.kara@atlas.k12.tr" for u in tl), [u["email"] for u in tl])

# 4 duyuru hedefleme
c, d = req("POST", "/announcements", {"title": "RG Veliler 6/A", "body": "x", "audiences": [{"type": "role", "role": "guardian"}, {"type": "class", "id": cls["6/A"]}], "publish": True}, t=M)
check("veli+6/A duyurusu oluştu", c in (200, 201), (c, d))
vs = [a["title"] for a in (req("GET", "/announcements", t=V)[1] or [])]
check("5/A velisi 'Veliler+6/A' duyurusunu GÖRMÜYOR", "RG Veliler 6/A" not in vs)
req("POST", "/announcements", {"title": "RG 5/A sınıfı", "body": "x", "audiences": [{"type": "class", "id": cls["5/A"]}], "publish": True}, t=M)
ss = [a["title"] for a in (req("GET", "/announcements", t=S)[1] or [])]
check("5/A sınıf duyurusu öğrenciye ulaşıyor", "RG 5/A sınıfı" in ss)
c, d = req("POST", "/announcements", {"title": "RG", "body": "x", "audiences": [{"type": "role", "role": "hacker"}], "publish": True}, t=M)
check("geçersiz rol reddediliyor", c == 400, (c, d))

# 5 personel öğrenci verisi
c, d = req("GET", "/students", t=P); check("personel /students erişemiyor", c == 403, (c, str(d)[:100]))
c, d = req("GET", "/principal/school/roster", t=P)
leak = c == 200 and any(s.get("guardianPhone") or s.get("birthDate") for s in d.get("students", []))
check("personel roster'da veli telefonu/doğum tarihi yok", not leak, (c, str(d)[:200]))

# 6 rehberlik notu maskeleme
gnotes = req("GET", "/guidance/notes", t=G)[1] or []
if gnotes:
    sid, body = gnotes[0]["studentId"], gnotes[0]["body"]
    mn = req("GET", f"/guidance/notes?studentId={sid}", t=M)[1] or []
    check("müdür rehberlik notunu açık metin görmüyor", all(n.get("body") != body for n in mn), mn[:1])
else:
    check("rehberlik demo notu var", False)

# 7 veli gizli rapor
c, d = req("POST", "/reports/student-development", {"studentId": EFE, "counselorNote": "RG GIZLI NOT"}, t=M)
check("gelişim raporu üretildi", c in (200, 201), (c, str(d)[:150]))
c, d = req("GET", f"/files?resourceType=student_report&resourceId={EFE}", t=V)
check("veli gizli raporu listeleyemiyor", c == 403 or (c == 200 and not d), (c, str(d)[:150]))

# 8 PDF
c, d = req("POST", "/reports/attendance", {"studentId": EFE}, t=M)
print("   rapor cevabı:", str(d)[:200])
check("devamsızlık raporu üretildi", c in (200, 201), (c, d))

# 9 rate limit XFF
hits = 0
for i in range(12):
    c, _ = req("POST", "/auth/login", {"email": "rg-ratelimit@demo.com", "password": "x"}, h={"X-Forwarded-For": f"1.2.3.{i}, 203.0.113.9"})
    hits += c == 429
check("X-Forwarded-For ile giriş limiti aşılamıyor", hits > 0, hits)

# 10 yoklama: iki farklı pazartesi
today = dt.date.today(); mon = today - dt.timedelta(days=today.weekday()); prev = mon - dt.timedelta(days=7)
sheet = lambda day: req("GET", f"/principal/attendance/classes/{cls['5/A']}?date={day}", t=M)[1]


def save(day, absent_idx):
    rows = sheet(day)["students"]
    recs = [{"studentId": r.get("studentId") or r.get("id"), "status": "absent" if i == absent_idx else "present", "note": ""} for i, r in enumerate(rows)]
    return req("PUT", f"/principal/attendance/classes/{cls['5/A']}?date={day}", {"records": recs}, t=M)


c1, d1 = save(prev.isoformat(), 2); c2, d2 = save(mon.isoformat(), 3)
check("geçen ve bu pazartesi yoklaması ayrı oturum", c1 == 200 and c2 == 200 and d1.get("sessionId") != d2.get("sessionId"), (c1, c2, str(d1)[:120], str(d2)[:120]))
a1 = [r for r in sheet(prev.isoformat())["students"] if r.get("status") == "absent"]
a2 = [r for r in sheet(mon.isoformat())["students"] if r.get("status") == "absent"]
check("iki günün devamsızları birbirini ezmiyor", a1 and a2 and a1[0].get("studentId") != a2[0].get("studentId"), (a1, a2))

# 11 ders programı oluşturucu
c, d = req("POST", "/schedules/generate", t=M)
ls = d["schedule"]["lessons"]
mins = lambda x: int(x[:2]) * 60 + int(x[3:5])
ov = sum(1 for i, a in enumerate(ls) for b in ls[i + 1:]
         if a["classId"] == b["classId"] and a["dayOfWeek"] == b["dayOfWeek"] and mins(a["startTime"]) < mins(b["endTime"]) and mins(b["startTime"]) < mins(a["endTime"]))
check("üretilen programda çakışan ders yok", ov == 0, ov)
check("dersler 5 güne dağılıyor", {1, 2, 3, 4, 5} <= {l["dayOfWeek"] for l in ls}, {l["dayOfWeek"] for l in ls})
check("taslak adı 'AI Taslak' değil", "AI Taslak" not in d["schedule"]["name"], d["schedule"]["name"])

# 12 şoför
c, d = req("POST", "/driver/sharing/start", {}, t=D); check("şoför seferi başlatıyor", c in (200, 201), (c, str(d)[:150]))
trip = d.get("trip", d) if isinstance(d, dict) else {}
tid = trip.get("id") if isinstance(trip, dict) else None
if tid:
    c, dd = req("POST", f"/driver/trips/{tid}/locations", {"latitude": 40.99, "longitude": 29.12, "capturedAt": "2030-01-01T00:00:00Z"}, t=D)
    check("gelecek GPS zamanı reddediliyor", c == 400, (c, dd))
    req("POST", "/driver/sharing/stop", {}, t=D)
else:
    print("   sefer cevabı:", str(d)[:300])
c, dd = req("GET", "/services/trips/00000000-0000-0000-0000-0000000000ff/live", t=M); check("bilinmeyen sefer 404", c == 404, c)

# 13 ödev 2020 tarihi
c, d = req("POST", "/homework/assignments", {"classId": cls["5/A"], "course": "Matematik", "title": "RG", "description": "x", "dueDate": "2020-01-01"}, t=T)
check("2020 teslim tarihli ödev reddediliyor", c == 400, (c, d))

# 14 AI gözlem notu
c, conv = req("POST", "/ai/conversations", {}, t=T)
c, d = req("POST", f"/ai/conversations/{conv['id']}/messages", {"content": "Kerem Akın adlı öğrenciye dikkat gözlemi ekle: Ödevini iki kez eksik getirdi."}, t=T)
pa = d.get("pendingAction") if isinstance(d, dict) else None
c2, _ = req("POST", f"/ai/actions/{pa['id']}/confirm", {}, t=T) if pa else (0, None)
notes = [o.get("note") for o in (req("GET", "/observations", t=T)[1] or [])]
check("AI gözlem taslağı onaylanıp doğru metinle kaydediliyor", c2 == 200 and "Ödevini iki kez eksik getirdi." in notes, (c2, notes[:3]))
c, d = req("POST", f"/ai/conversations/{conv['id']}/messages", {"content": "Bugünkü derslerimi özetle"}, t=T)
check("AI 'bugünkü derslerim' cevap veriyor", c == 200 and "dersiniz" in json.dumps(d, ensure_ascii=False), str(d)[:200])

print(f"\n{sum(ok for _, ok in R)}/{len(R)} geçti")

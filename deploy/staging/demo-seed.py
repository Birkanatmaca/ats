#!/usr/bin/env python3
"""OGTA tanıtım okulunu gösterilebilir verilerle doldurur.

Veriyi doğrudan veritabanına yazmaz: müdür, öğretmen ve öğrenci hesaplarıyla API'yi kullanır,
yani uygulamada elle yapılabilecek işlemlerin aynısını yapar. demo-accounts.sql çalıştırıldıktan
sonra bir kez çalıştırılır; ikinci kez çalıştırılırsa hiçbir şey yapmadan çıkar.

    python3 deploy/staging/demo-seed.py https://panel.ogtasis.com
"""
import datetime as dt
import json
import sys
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080").rstrip("/") + "/api/v1"
PASSWORD = "Par0la.123"
TOKENS = {}
WARNINGS = []


def call(role, method, path, body=None):
    headers = {"Content-Type": "application/json"}
    if role:
        headers["Authorization"] = "Bearer " + TOKENS[role]
    data = json.dumps(body).encode() if body is not None else (b"{}" if method in ("POST", "PATCH", "PUT") else None)
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            text = resp.read().decode()
            return resp.status, (json.loads(text).get("data") if text else None)
    except urllib.error.HTTPError as err:
        return err.code, err.read().decode()[:200]


def must(role, method, path, body=None, what=""):
    status, data = call(role, method, path, body)
    if status not in (200, 201, 204):
        WARNINGS.append(f"{what or path}: {status} {data}")
        print(f"  ! {what or path}: {status} {str(data)[:120]}")
        return None
    return data


def login(role, email, password=PASSWORD):
    status, data = call(None, "POST", "/auth/login", {"email": email, "password": password})
    if status != 200:
        raise SystemExit(f"{email} giriş yapamadı: {status} {data}")
    TOKENS[role] = data["accessToken"]
    return data["principal"]


def set_password(email, temporary):
    """Yeni açılan hesabın geçici şifresini tanıtım şifresiyle değiştirir."""
    login("_tmp", email, temporary)
    must("_tmp", "POST", "/auth/password/first-login", {"newPassword": PASSWORD}, f"{email} şifre")


today = dt.date.today()
day = lambda offset: (today + dt.timedelta(days=offset)).isoformat()

principal = login("mudur", "mudur@demo.com")
teacher = login("ogretmen", "ogretmen@demo.com")
login("ogrenci", "ogrenci@demo.com")
login("veli", "veli@demo.com")
login("rehberlik", "rehberlik@demo.com")
staff_user = login("personel", "personel@demo.com")

if call("mudur", "GET", "/homework/assignments")[1]:
    raise SystemExit("Tanıtım verisi zaten yüklü (ödev kayıtları var); hiçbir şey değiştirilmedi.")

roster = must("mudur", "GET", "/principal/school/roster")
classes = {c["name"]: c["id"] for c in roster["classes"]}
students = roster["students"]
subjects = {s["name"]: s["id"] for s in must("mudur", "GET", "/subjects")}
me = must("ogrenci", "GET", "/student/me")
demo_student = me["studentId"]
class_a, class_b = me["classId"], classes.get("6/A")
by_class = lambda cid: [s for s in students if s["classId"] == cid and s["status"] == "active"]
print(f"Okul: {len(classes)} sınıf, {len(students)} öğrenci; tanıtım öğrencisi {me['fullName']} ({me['className']})")

# ------------------------------------------------------------------ Öğretmen kadrosu
print("Öğretmenler")
staff_teachers = {"Matematik": teacher["userId"]}
for subject, email, first, last in (
    ("Türkçe", "turkce@demo.com", "Murat", "Aksoy"),
    ("Fen Bilimleri", "fen@demo.com", "Zeynep", "Yıldırım"),
    ("Yaşam Becerileri", "yasam@demo.com", "Hakan", "Demir"),
):
    created = must("mudur", "POST", "/principal/teachers", {"email": email, "firstName": first, "lastName": last, "title": f"{subject} Öğretmeni"}, email)
    if created:
        set_password(email, created["temporaryPassword"])
        staff_teachers[subject] = login(subject, email)["userId"]

# ------------------------------------------------------------------ Ders programı
print("Ders programı")
cycle = [name for name in ("Matematik", "Türkçe", "Fen Bilimleri", "Yaşam Becerileri") if name in staff_teachers and name in subjects]
slots = [("09:00", "09:40"), ("09:50", "10:30"), ("10:40", "11:20"), ("11:30", "12:10"), ("13:10", "13:50"), ("14:00", "14:40")]
grid = [(d, s, e) for d in range(1, 6) for (s, e) in slots]  # 30 ders saati
show_classes = [(class_a, 0, "Derslik 5A")] + ([(class_b, 1, "Derslik 6A")] if class_b else [])
requirements = []
for cid, shift, _room in show_classes:
    counts = {}
    for i in range(len(grid)):
        name = cycle[(i + shift) % len(cycle)]
        counts[name] = counts.get(name, 0) + 1
    requirements += [{"classId": cid, "subjectId": subjects[name], "weeklyHours": hours} for name, hours in counts.items()]
must("mudur", "POST", "/scheduling/requirements", requirements, "ders ihtiyaçları")
generated = must("mudur", "POST", "/schedules/generate", what="program taslağı")
if generated:
    draft = generated["schedule"]
    per_class = {cid: sorted([l for l in draft["lessons"] if l["classId"] == cid], key=lambda l: l["id"]) for cid, _s, _r in show_classes}
    # Bir sınıfın ya da öğretmenin aynı saatte iki dersi olamaz. Dersler tek tek taşınırken ara
    # durumda çakışma olmasın diye önce hepsi hafta sonuna, birbirinden farklı saatlere alınır.
    parked = 0
    for lessons in per_class.values():
        for lesson in lessons:
            start = f"{5 + parked // 60:02d}:{parked % 60:02d}"
            end = f"{5 + (parked + 1) // 60:02d}:{(parked + 1) % 60:02d}"
            must("mudur", "PATCH", f"/schedules/{draft['id']}/lessons/{lesson['id']}", {"dayOfWeek": 6, "startTime": start, "endTime": end}, "ders taşıma")
            parked += 1
    for cid, shift, room in show_classes:
        lessons = per_class[cid]
        placed = 0
        for i, lesson in enumerate(lessons[: len(grid)]):
            d, start, end = grid[i]
            name = cycle[(i + shift) % len(cycle)]
            ok = must("mudur", "PATCH", f"/schedules/{draft['id']}/lessons/{lesson['id']}", {
                "teacherId": staff_teachers[name], "subjectId": subjects[name], "dayOfWeek": d, "startTime": start, "endTime": end, "room": room}, "ders yerleştirme")
            placed += 1 if ok else 0
        print(f"  {room}: {placed}/{len(lessons)} ders yerleştirildi")
        if len(lessons) != len(grid):
            WARNINGS.append(f"{room}: taslakta {len(lessons)} ders oluştu, {len(grid)} bekleniyordu")
    must("mudur", "POST", f"/schedules/{draft['id']}/publish", what="program yayını")
    # Haftalık kapasite: ders programı oluşturucu öğretmen yükünü bu değerle karşılaştırır.
    for item in must("mudur", "GET", "/teachers") or []:
        if item.get("userId") in staff_teachers.values():
            must("mudur", "PATCH", f"/teachers/{item['id']}", {"weeklyLessonHours": 24}, "haftalık ders saati")

# ------------------------------------------------------------------ Yoklama
print("Yoklama")
for offset, statuses in ((-1, {0: "late"}), (0, {1: "absent"})):
    date = day(offset)
    if dt.date.fromisoformat(date).weekday() >= 5:
        continue
    sheet = must("mudur", "GET", f"/principal/attendance/classes/{class_a}?date={date}", what="yoklama sayfası") or {}
    rows = sheet.get("students") or []
    # Tanıtım öğrencisi dün geç kaldı; bugün başka bir öğrenci gelmedi.
    ordered = sorted(rows, key=lambda r: (r.get("studentId") or r.get("id")) != demo_student)
    records = [{"studentId": r.get("studentId") or r.get("id"), "status": statuses.get(i, "present"), "note": ""} for i, r in enumerate(ordered)]
    if records:
        must("mudur", "PUT", f"/principal/attendance/classes/{class_a}?date={date}", {"records": records}, f"yoklama {date}")

# ------------------------------------------------------------------ Ödevler
print("Ödevler")
homework = {}
for role, course, title, description, due in (
    ("ogretmen", "Matematik", "Kesirlerde toplama ve çıkarma", "Çalışma kağıdındaki 1-12. soruları defterinize çözün.", 3),
    ("ogretmen", "Matematik", "Ondalık gösterim çalışma kağıdı", "Ders kitabı sayfa 84-85, tüm alıştırmalar.", -1),
    ("ogretmen", "Matematik", "Problem çözme: yüzdeler", "Günlük hayattan 5 yüzde problemi yazıp çözün.", 6),
    ("Türkçe", "Türkçe", "Kitap özeti", "Bu ay okuduğunuz kitabın bir sayfalık özetini yazın.", 5),
):
    if role not in TOKENS:
        continue
    item = must(role, "POST", "/homework/assignments", {"classId": class_a, "course": course, "title": title, "description": description, "dueDate": day(due)}, title)
    if item:
        homework[title] = item["id"]
first = homework.get("Kesirlerde toplama ve çıkarma")
if first:
    must("ogrenci", "POST", f"/student/homework/{first}/submit", {"content": "12 sorunun tamamını çözdüm. 9. soruda payda eşitlemede zorlandım."}, "ödev teslimi")
    entries = (must("ogretmen", "GET", f"/homework/assignments/{first}/submissions") or {}).get("entries") or []
    submitted = next((e for e in entries if e.get("submission")), None)
    if submitted:
        must("ogretmen", "PATCH", f"/homework/submissions/{submitted['submission']['id']}", {"score": 90, "feedback": "Çok iyi. Son iki soruyu derste birlikte çözelim; payda eşitlemeyi tekrar et."}, "ödev puanı")

# ------------------------------------------------------------------ Notlar
print("Notlar")
class_students = by_class(class_a)


def scores(base, step):
    # Tanıtım öğrencisi listenin ortasında bir not alır; dağılım gerçekçi olsun diye kademeli.
    return [{"studentId": s["id"], "score": max(40, min(100, base + ((i * 7) % 5 - 2) * step))} for i, s in enumerate(class_students)]


for role, subject, name, kind, max_score, offset, base in (
    ("ogretmen", "Matematik", "1. Dönem 1. Yazılı", "exam", 100, -21, 72),
    ("ogretmen", "Matematik", "Kesirler quiz", "quiz", 100, -9, 78),
    ("ogretmen", "Matematik", "1. Performans ödevi", "performance", 100, -5, 85),
    ("ogretmen", "Matematik", "Sınıf içi davranış (Kasım)", "behavior", 100, -3, 90),
    ("Türkçe", "Türkçe", "Okuma anlama sınavı", "exam", 100, -12, 76),
    ("Fen Bilimleri", "Fen Bilimleri", "Madde ve değişim yazılısı", "exam", 100, -7, 68),
):
    if role not in TOKENS or subject not in subjects:
        continue
    item = must(role, "POST", "/academic/assessments", {"name": name, "subjectId": subjects[subject], "classId": class_a, "assessmentType": kind, "maxScore": max_score, "assessmentDate": day(offset)}, name)
    if item and class_students:
        must(role, "POST", f"/academic/assessments/{item['id']}/results", {"results": scores(base, 6)}, f"{name} notları")

# ------------------------------------------------------------------ Gözlemler
print("Gözlemler")
for student, category, note in (
    (demo_student, "participation", "Son iki haftada derse katılımı belirgin şekilde arttı; kesirlerde hâlâ desteğe ihtiyacı var."),
    (class_students[0]["id"] if class_students else demo_student, "behavior", "Grup çalışmasında arkadaşlarına yardım etti, sorumluluk aldı."),
):
    must("ogretmen", "POST", "/observations", {"studentId": student, "category": category, "note": note}, "gözlem")

# ------------------------------------------------------------------ Rehberlik
# Rehber öğretmen ekranları boş kalmasın: bir öğrenci için risk takibi, görüşme notu, destek planı
# ve vaka dosyası açılır. Veliyle paylaşılan tek kayıt, veli uygulamasındaki rehberlik bilgisidir.
print("Rehberlik")
guidance_student = next((s for s in class_students if s["id"] != demo_student), None)
if guidance_student:
    gid = guidance_student["id"]
    must("ogretmen", "POST", "/observations", {"studentId": gid, "category": "attention", "note": "Son iki derste dikkati çabuk dağıldı, ödevleri eksik getirdi."}, "gözlem (rehberlik)")
    must("rehberlik", "POST", "/guidance/risk-trackings", {"studentId": gid, "reason": "Tekrarlayan dikkat sorunu ve ödev eksikliği"}, "risk takibi")
    must("rehberlik", "POST", "/guidance/notes", {"studentId": gid, "noteType": "meeting", "title": "Öğrenciyle ilk görüşme",
                                                  "body": "Öğrenci uyku düzeninin bozulduğunu ve ödevlere yetişemediğini anlattı. Haftalık takip önerildi."}, "rehberlik notu")
    must("rehberlik", "POST", "/guidance/support-plans", {"studentId": gid, "title": "Dikkat ve ödev düzeni destek planı",
                                                          "description": "Haftalık kısa görüşme, sınıf öğretmeniyle ödev takibi, veliyle iki haftada bir bilgilendirme.",
                                                          "status": "open", "dueDate": day(28)}, "destek planı")
    case = must("rehberlik", "POST", "/guidance/cases", {"studentId": gid, "title": "Dikkat ve ödev takibi", "summary": "Öğretmen gözlemleri ve görüşme sonrası açıldı.",
                                                         "priority": "high", "sensitivity": "sensitive_student"}, "vaka dosyası")
    if case:
        must("rehberlik", "POST", f"/guidance/cases/{case['id']}/events", {"eventType": "meeting", "title": "Öğrenci görüşmesi",
                                                                          "body": "Uyku düzeni ve ders çalışma planı konuşuldu.", "visibility": "guidance_only"}, "vaka görüşmesi")
        must("rehberlik", "POST", f"/guidance/cases/{case['id']}/events", {"eventType": "follow_up", "title": "Veliye bilgilendirme",
                                                                          "body": "Ödev takibi için evde günlük kısa kontrol önerildi.", "visibility": "shared_with_guardian"}, "veli bilgilendirmesi")

# ------------------------------------------------------------------ Tahsilat
print("Tahsilat")
plan = must("mudur", "POST", f"/billing/students/{demo_student}/plans", {"name": "2026-2027 Eğitim Ücreti", "totalAmount": 120000, "currency": "TRY", "startDate": day(-75), "installmentCount": 8}, "ödeme planı")
if plan:
    installments = sorted([i for i in must("mudur", "GET", f"/billing/installments?studentId={demo_student}") or []], key=lambda i: i["dueDate"])
    for inst, method in zip(installments[:2], ("bank_transfer", "card")):
        must("mudur", "POST", f"/billing/installments/{inst['id']}/payments", {"amount": inst["amount"], "method": method, "note": "Tanıtım kaydı"}, "ödeme")
other = next((s for s in class_students if s["id"] != demo_student), None)
if other:
    plan2 = must("mudur", "POST", f"/billing/students/{other['id']}/plans", {"name": "2026-2027 Eğitim Ücreti", "totalAmount": 96000, "currency": "TRY", "startDate": day(-20), "installmentCount": 6}, "ikinci plan")
    if plan2:
        inst2 = sorted(must("mudur", "GET", f"/billing/installments?studentId={other['id']}") or [], key=lambda i: i["dueDate"])
        if inst2:
            must("mudur", "POST", f"/billing/installments/{inst2[0]['id']}/payments", {"amount": 8000, "method": "cash", "note": "Kısmi ödeme"}, "kısmi ödeme")

# ------------------------------------------------------------------ Okul yaşamı
print("Okul yaşamı")
menus = [("Mercimek çorbası, tavuk sote, bulgur pilavı", ["Süt"]), ("Ezogelin çorbası, etli nohut, pirinç pilavı", []), ("Domates çorbası, fırın köfte, makarna", ["Gluten", "Süt"]),
         ("Yayla çorbası, sebzeli tavuk, bulgur pilavı", ["Süt"]), ("Tarhana çorbası, kuru fasulye, pilav, cacık", ["Süt", "Gluten"])]
added = 0
for offset in range(0, 9):
    date = today + dt.timedelta(days=offset)
    if date.weekday() >= 5 or added >= len(menus):
        continue
    title, allergens = menus[added]
    must("mudur", "POST", "/life/meals", {"date": date.isoformat(), "mealType": "lunch", "title": title, "description": "Mevsim salatası ve meyve ile", "allergens": allergens}, "menü")
    added += 1
next_school_day = next(today + dt.timedelta(days=o) for o in range(1, 5) if (today + dt.timedelta(days=o)).weekday() < 5)
at = lambda d, h, m: dt.datetime.combine(d, dt.time(h, m)).astimezone().isoformat()
study = must("mudur", "POST", "/life/study-sessions", {"title": "Matematik problem çözme etüdü", "subjectId": subjects.get("Matematik"), "classId": class_a, "teacherUserId": teacher["userId"],
                                                        "startsAt": at(next_school_day, 15, 0), "endsAt": at(next_school_day, 16, 0), "capacity": 12}, "etüt")
if study:
    must("mudur", "POST", f"/life/study-sessions/{study['id']}/attendance", {"records": [{"studentId": demo_student, "status": "attended"}]}, "etüt katılımı")
club = must("mudur", "POST", "/life/clubs", {"name": "Robotik Kulübü", "description": "Kodlama ve basit robot tasarımı", "advisorUserId": teacher["userId"], "capacity": 16}, "kulüp")
if club:
    for s in [demo_student] + [s["id"] for s in class_students[:2] if s["id"] != demo_student]:
        must("mudur", "POST", f"/life/clubs/{club['id']}/memberships", {"studentId": s}, "kulüp üyeliği")
must("mudur", "POST", "/life/clubs", {"name": "Satranç Kulübü", "description": "Haftalık turnuva ve açılış çalışmaları", "advisorUserId": staff_teachers.get("Türkçe", teacher["userId"]), "capacity": 20}, "kulüp")

# ------------------------------------------------------------------ Duyurular
print("Duyurular")
for title, body, audience in (
    ("Veli toplantısı 12 Aralık Cumartesi", "1. dönem veli toplantımız 12 Aralık Cumartesi 10.00'da sınıflarda yapılacaktır. Katılımınızı bekleriz.", "all"),
    ("Yarıyıl karneleri hakkında", "Karneler 22 Ocak Cuma günü son ders saatinde dağıtılacaktır. Not girişleri 15 Ocak'a kadar tamamlanmalıdır.", "all"),
    ("Not girişleri için son tarih", "Öğretmenlerimizin 1. dönem performans ve davranış notlarını 15 Ocak'a kadar sisteme girmesi rica olunur.", "teachers"),
):
    must("mudur", "POST", "/announcements", {"title": title, "body": body, "audience": audience, "publish": True}, title)

# ------------------------------------------------------------------ Personel
print("Personel")
for email, first, last, phone, tag, title, tasks in (
    ("yemekhane@demo.com", "Osman", "Kaya", "0555 201 30 40", "cafeteria", "Aşçı", [("Haftalık erzak sayımı", "Eksikler listelenip müdür yardımcısına iletilecek.", 1, "weekly"), ("Öğle servisi hazırlığı", "", 0, "daily")]),
    ("guvenlik@demo.com", "Kemal", "Şen", "0555 201 50 60", "security", "Güvenlik görevlisi", [("Ana kapı ziyaretçi defteri", "Gün sonunda idareye teslim edilecek.", 0, "daily")]),
):
    created = must("mudur", "POST", "/principal/staff", {"email": email, "firstName": first, "lastName": last, "phone": phone, "tag": tag, "title": title}, email)
    if not created:
        continue
    set_password(email, created["temporaryPassword"])
    for task_title, description, due, repeat in tasks:
        must("mudur", "POST", "/principal/staff-tasks", {"assigneeId": created["member"]["userId"], "title": task_title, "description": description, "dueDate": day(due), "repeat": repeat}, task_title)
# Tanıtım personelinin bir görevi tamamlanmış görünsün.
mine = must("personel", "GET", "/staff/tasks") or []
if mine:
    must("personel", "PATCH", f"/staff/tasks/{mine[-1]['id']}", {"status": "done"}, "görev tamamlama")

# ------------------------------------------------------------------ Yetki devri
print("Yetkiler")
must("mudur", "PUT", f"/principal/teachers/{teacher['userId']}/pages", {"pages": ["billing"]}, "öğretmen yetkisi")
must("mudur", "PUT", f"/principal/staff/{staff_user['userId']}/pages", {"pages": ["life"]}, "personel yetkisi")

# ------------------------------------------------------------------ Destek
must("ogretmen", "POST", "/support/tickets", {"type": "suggestion", "subject": "Ders programında haftalık görünüm", "message": "Öğretmen ekranında haftanın tamamını tek tabloda görebilmek çok işimize yarar."}, "destek talebi")

print()
if WARNINGS:
    print(f"Tamamlandı, {len(WARNINGS)} uyarıyla:")
    for item in WARNINGS:
        print(" -", item[:200])
else:
    print("Tamamlandı, uyarı yok.")

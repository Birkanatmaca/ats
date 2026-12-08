"""OGTA yerel API güvenlik testleri: JWT, SQL injection, IDOR, yetki yükseltme, dosya, CORS, brute-force.

YALNIZCA yerel/test ortamında çalıştırın (demo hesaplar ve demo-seed gerekir):
    python -X utf8 scripts/qa/security.py
"""
import base64, hashlib, hmac, json, time, urllib.request, urllib.error, urllib.parse

import os
HOST = os.environ.get("OGTA_API", "http://localhost:8080").rstrip("/")
BASE = HOST + "/api/v1"
PW = "Par0la.123"
R = []


def raw(m, url, body=None, headers=None, data=None):
    hd = {"Content-Type": "application/json"}
    hd.update(headers or {})
    if data is None and body is not None:
        data = json.dumps(body).encode()
    r = urllib.request.Request(url, data=data, method=m, headers=hd)
    try:
        with urllib.request.urlopen(r, timeout=30) as x:
            return x.status, dict(x.headers), x.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()


def req(m, p, b=None, t=None, h=None):
    hd = dict(h or {})
    if t:
        hd["Authorization"] = "Bearer " + t
    c, hs, body = raw(m, BASE + p, b, hd)
    try:
        return c, json.loads(body)
    except Exception:
        return c, body[:300]


def check(name, ok, info=""):
    R.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  -> " + str(info)[:300]))


def login(email, pw=PW, portal=None):
    b = {"email": email, "password": pw}
    if portal:
        b["portal"] = portal
    c, d = req("POST", "/auth/login", b)
    return d["data"]["accessToken"] if c == 200 else None


def data(d):
    return d.get("data") if isinstance(d, dict) else None


M = login("mudur@demo.com"); T = login("ogretmen@demo.com"); V = login("veli@demo.com")
S = login("ogrenci@demo.com"); G = login("rehberlik@demo.com"); D = login("sofor@demo.com")
check("demo logins", all([M, T, V, S, G, D]))

# ---- 1. Kimlik doğrulama / JWT ----
check("no token -> 401", req("GET", "/me")[0] == 401)
check("garbage token -> 401", req("GET", "/me", t="abc.def.ghi")[0] == 401)
hdr, pay, sig = M.split(".")
none_hdr = base64.urlsafe_b64encode(json.dumps({"alg": "none", "typ": "JWT"}).encode()).rstrip(b"=").decode()
check("alg=none token -> 401", req("GET", "/me", t=f"{none_hdr}.{pay}.")[0] == 401)
p = json.loads(base64.urlsafe_b64decode(pay + "=="))
p2 = dict(p, role="super_admin")
for k in list(p2):
    if isinstance(p2[k], str) and p2[k] == "principal":
        p2[k] = "super_admin"
pay2 = base64.urlsafe_b64encode(json.dumps(p2).encode()).rstrip(b"=").decode()
check("tampered payload (role escalation) -> 401", req("GET", "/me", t=f"{hdr}.{pay2}.{sig}")[0] == 401)
dev = hmac.new(b"ots-dev-jwt-secret-change-in-production", f"{hdr}.{pay2}".encode(), hashlib.sha256).digest()
devsig = base64.urlsafe_b64encode(dev).rstrip(b"=").decode()
check("token signed with default dev secret -> 401", req("GET", "/me", t=f"{hdr}.{pay2}.{devsig}")[0] == 401)
c, _ = req("GET", "/super-admin/audit-logs", t=M)
check("principal cannot reach super-admin", c in (401, 403), c)
c, _ = req("GET", "/me", h={"X-Role": "super_admin", "X-User-Id": p.get("sub", "x")})
check("X-Role/X-User-Id headers do not authenticate", c == 401, c)

# ---- 2. SQL injection ----
payloads = ["' OR '1'='1", "' OR 1=1--", "admin'--", "\" OR \"\"=\"", "'; SELECT pg_sleep(3);--",
            "' UNION SELECT NULL,NULL,NULL--", "1' AND (SELECT 1 FROM pg_sleep(3))='1"]
for pl in payloads:
    t0 = time.time()
    c, d = req("POST", "/auth/login", {"email": pl, "password": pl})
    dt = time.time() - t0
    check(f"login SQLi {pl[:22]!r} rejected", c in (400, 401, 429) and dt < 2.5, (c, round(dt, 2)))
    c, d = req("POST", "/auth/login", {"email": "mudur@demo.com" + pl, "password": "x"})
    check(f"login email-suffix SQLi {pl[:15]!r}", c in (400, 401, 429), c)
for pl in payloads + ["%", "_", "\\"]:
    q = urllib.parse.quote(pl)
    t0 = time.time()
    c, d = req("GET", f"/students?q={q}&page=1&limit=5", t=M)
    dt = time.time() - t0
    rows = data(d)
    n = len(rows) if isinstance(rows, list) else len((rows or {}).get("items", []) or []) if isinstance(rows, dict) else -1
    check(f"roster search SQLi {pl[:22]!r}: no error/no dump/no delay", c == 200 and dt < 2.5 and n <= 1, (c, n, round(dt, 2)))
c, d = req("GET", "/students?q=" + urllib.parse.quote("1'||(SELECT version())||'"), t=M)
check("roster search no DB error leak", c == 200 and b"PostgreSQL" not in json.dumps(d).encode(), c)
c, d = req("GET", "/students/" + urllib.parse.quote("1' OR '1'='1") + "/academic-summary", t=M)
check("path-param SQLi -> 4xx, no 500", 400 <= c < 500, c)

# ---- 3. Yetki / IDOR ----
c, kids = req("GET", "/guardian/me/students", t=V)
my_ids = {k["id"] for k in (data(kids) or [])}
c, allst = req("GET", "/students?page=1&limit=200", t=M)
rows = data(allst)
rows = rows if isinstance(rows, list) else (rows or {}).get("items", [])
other = next((s["id"] for s in rows if s["id"] not in my_ids), None)
check("found foreign student for IDOR", other is not None)
for path in ["/guardian/students/{}/attendance", "/guardian/students/{}/schedule", "/guardian/students/{}/billing",
             "/guardian/students/{}/academic-report", "/guardian/students/{}/guidance-updates"]:
    c, _ = req("GET", path.format(other), t=V)
    check("guardian IDOR " + path.split("{}")[1], c in (403, 404), c)
for who, tok in [("teacher", T), ("guardian", V), ("student", S), ("driver", D)]:
    c, _ = req("GET", "/principal/users", t=tok)
    check(f"{who} cannot list school users", c in (401, 403), c)
c, _ = req("GET", "/guidance/cases", t=T)
check("teacher cannot read guidance cases", c in (401, 403), c)
c, users = req("GET", "/principal/users", t=M)
ulist = data(users) or []
me_id = p.get("sub") or p.get("uid") or p.get("userId")
for u in ulist:
    if u.get("role") in ("principal", "system_admin") and u.get("id") != me_id:
        c, _ = req("PATCH", f"/principal/users/{u['id']}", {"email": "attacker@evil.test", "fullName": u.get("fullName", "x")}, t=M)
        check("principal cannot hijack another admin's email", c == 403, c)
        break
else:
    print("INFO no second admin in demo tenant; checking self-edit + promotion instead")
teacher = next((u for u in ulist if u.get("role") == "teacher"), None)
if teacher:
    c, _ = req("PATCH", f"/principal/users/{teacher['id']}", {"email": teacher["email"], "fullName": teacher["fullName"], "role": "principal"}, t=M)
    check("principal cannot promote teacher to principal", c == 403, c)
mine = next((u for u in ulist if u.get("id") == me_id), None)
if mine:
    c, _ = req("PATCH", f"/principal/users/{me_id}", {"email": "x@evil.test", "fullName": mine["fullName"]}, t=M)
    check("principal cannot change own login email via admin endpoint", c == 403, c)

# ---- 4. Dosyalar ----
for key in ["../../etc/passwd", "..%2F..%2Fgo.mod", "%2e%2e/%2e%2e/go.mod", "....//....//go.mod", "C:/Windows/win.ini"]:
    c, h, b = raw("GET", BASE + "/files/" + key, headers={"Authorization": "Bearer " + M})
    check(f"file path traversal {key!r}", c in (400, 403, 404) and b"module" not in b and b"root:" not in b, c)
    c, h, b = raw("GET", BASE + "/files/public/" + key)
    check(f"public file traversal {key!r}", c in (400, 401, 403, 404) and b"module" not in b, c)
boundary = "XBOUND"
evil = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"resourceType\"\r\n\r\nprofile\r\n"
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"x.html\"\r\nContent-Type: text/html\r\n\r\n"
        f"<script>alert(1)</script>\r\n--{boundary}--\r\n").encode()
c, h, b = raw("POST", BASE + "/files/upload", data=evil, headers={"Authorization": "Bearer " + M, "Content-Type": f"multipart/form-data; boundary={boundary}"})
check("HTML/script upload rejected", c in (400, 415), (c, b[:120]))

# ---- 5. Başlıklar, CORS, gövde, brute-force ----
c, h, _ = raw("GET", BASE + "/me", headers={"Authorization": "Bearer " + M, "Origin": "https://evil.example"})
check("CORS does not reflect evil origin", h.get("Access-Control-Allow-Origin") not in ("https://evil.example", "*"), h.get("Access-Control-Allow-Origin"))
for k in ["X-Content-Type-Options", "X-Frame-Options", "Content-Security-Policy"]:
    check("security header " + k, k in h, list(h))
check("no server version leak", "Server" not in h or "go" not in h.get("Server", "").lower(), h.get("Server"))
big = b'{"email":"' + b"a" * (12 * 1024 * 1024) + b'","password":"x"}'
c, _, _ = raw("POST", BASE + "/auth/login", data=big)
check("oversized body rejected (413/400)", c in (400, 413), c)
c1, d1 = req("POST", "/auth/password/forgot", {"email": "mudur@demo.com"})
c2, d2 = req("POST", "/auth/password/forgot", {"email": "yok-boyle-biri@demo.com"})
check("forgot-password no user enumeration", c1 == c2 and json.dumps(d1) == json.dumps(d2), (c1, c2, d1, d2))
codes = []
for i in range(15):
    codes.append(req("POST", "/auth/login", {"email": "brute@demo.com", "password": f"wrong{i}"})[0])
check("login brute force rate-limited (429)", 429 in codes, codes)
c, d = req("POST", "/auth/login", {"email": "mudur@demo.com", "password": "yanlis"})
c2, d2 = req("POST", "/auth/login", {"email": "olmayan@demo.com", "password": "yanlis"})
check("login error identical for unknown user", (c, json.dumps(d).replace("\\", "")[:60]) == (c2, json.dumps(d2).replace("\\", "")[:60]) or c == 429, (d, d2))

print(f"\n{sum(ok for _, ok in R)}/{len(R)} passed")

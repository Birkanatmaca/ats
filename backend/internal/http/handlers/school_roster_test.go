package handlers

import (
	"net/http"
	"strings"
	"testing"
	"time"

	identityapp "ots/backend/internal/app/identity"
	schoolapp "ots/backend/internal/app/school"
	superadminapp "ots/backend/internal/app/superadmin"
	schooldomain "ots/backend/internal/domain/school"
	superadminDomain "ots/backend/internal/domain/superadmin"
	"ots/backend/internal/http/middleware"
	platformauth "ots/backend/internal/platform/auth"
	"ots/backend/internal/platform/httpx"
	"ots/backend/internal/repository/memory"
)

func TestStudentValidationNamesGenderAndSearch(t *testing.T) {
	server := newHandlerTestServer()
	token := server.login(t, "mudur@atlas.k12.tr", "OtsMudur!2026")

	base := func(number string) map[string]any {
		return map[string]any{"firstName": "Ayşe", "lastName": "Çelik Öztürk", "schoolNumber": number, "classId": "class-5a"}
	}
	// Geçersiz veriler 400 ve açıklayıcı Türkçe mesaj döner.
	for name, mutate := range map[string]func(map[string]any){
		"leap":   func(m map[string]any) { m["birthDate"] = "2014-02-29" },
		"format": func(m map[string]any) { m["birthDate"] = "15.03.2014" },
		"future": func(m map[string]any) { m["birthDate"] = "2999-01-01" },
		"long":   func(m map[string]any) { m["firstName"] = strings.Repeat("a", 101) },
		"phone":  func(m map[string]any) { m["guardianName"] = "Veli"; m["guardianPhone"] = "abc" },
		"gender": func(m map[string]any) { m["gender"] = "x" },
	} {
		body := base("QAM-900")
		mutate(body)
		rec := server.request(http.MethodPost, "/api/v1/students", token, body)
		if rec.Code != http.StatusBadRequest || !strings.Contains(rec.Body.String(), "VALIDATION_ERROR") {
			t.Fatalf("%s: status = %d, body = %s", name, rec.Code, rec.Body.String())
		}
	}

	body := base("QAM-001")
	body["gender"] = "Kız"
	body["birthDate"] = "2014-03-15"
	rec := server.request(http.MethodPost, "/api/v1/students", token, body)
	if rec.Code != http.StatusCreated {
		t.Fatalf("create status = %d, body = %s", rec.Code, rec.Body.String())
	}
	created := decodeData[schooldomain.PrincipalRosterStudent](t, rec)
	if created.FirstName != "Ayşe" || created.LastName != "Çelik Öztürk" || created.Gender != "female" {
		t.Fatalf("unexpected student: %+v", created)
	}

	// Okul numarası tekrarı büyük/küçük harf duyarsızdır.
	if rec := server.request(http.MethodPost, "/api/v1/students", token, base("qam-001")); rec.Code != http.StatusConflict {
		t.Fatalf("duplicate number status = %d, body = %s", rec.Code, rec.Body.String())
	}

	// Aynı sınıfla yeniden kaydetmek başarılı olmalı.
	if rec := server.request(http.MethodPatch, "/api/v1/students/"+created.ID, token, map[string]any{"classId": "class-5a", "lastName": "Çelik Öztürk"}); rec.Code != http.StatusOK {
		t.Fatalf("same-class update status = %d, body = %s", rec.Code, rec.Body.String())
	}

	search := func(q string) httpx.PageResult[schooldomain.PrincipalRosterStudent] {
		rec := server.request(http.MethodGet, "/api/v1/students?q="+q, token, nil)
		if rec.Code != http.StatusOK {
			t.Fatalf("search %q status = %d", q, rec.Code)
		}
		return decodeData[httpx.PageResult[schooldomain.PrincipalRosterStudent]](t, rec)
	}
	if page := search("Ayse"); page.Total == 0 {
		t.Fatalf("Ayse should match Ayşe")
	}
	if page := search("%25"); page.Total != 0 {
		t.Fatalf("%% should be literal, got %d", page.Total)
	}
}

func TestClassDuplicateAndDelete(t *testing.T) {
	server := newHandlerTestServer()
	token := server.login(t, "mudur@atlas.k12.tr", "OtsMudur!2026")

	rec := server.request(http.MethodPost, "/api/v1/classes", token, map[string]any{"name": "12/Z"})
	if rec.Code != http.StatusCreated {
		t.Fatalf("create class status = %d, body = %s", rec.Code, rec.Body.String())
	}
	class := decodeData[schooldomain.PrincipalRosterClass](t, rec)
	if rec := server.request(http.MethodPost, "/api/v1/classes", token, map[string]any{"name": "12/z"}); rec.Code != http.StatusConflict {
		t.Fatalf("duplicate class status = %d", rec.Code)
	}
	if rec := server.request(http.MethodDelete, "/api/v1/classes/class-5a", token, nil); rec.Code != http.StatusConflict {
		t.Fatalf("delete class with students status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if rec := server.request(http.MethodDelete, "/api/v1/classes/"+class.ID, token, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("delete empty class status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if rec := server.request(http.MethodDelete, "/api/v1/classes/"+class.ID, token, nil); rec.Code != http.StatusNotFound {
		t.Fatalf("delete deleted class status = %d", rec.Code)
	}
}

// newSchoolAdminTestServer okul ve kurum kullanıcısı uçları için (superadmin servisiyle) test sunucusu kurar.
func newSchoolAdminTestServer() handlerTestServer {
	now := time.Now().UTC().Truncate(time.Second)
	clock := func() time.Time { return now }
	store := memory.NewStore(clock)
	jwtIssuer := platformauth.NewJWT("handler-test-secret", time.Hour, 24*time.Hour)
	h := New(Dependencies{
		Identity:   identityapp.NewService(store, jwtIssuer, clock),
		School:     schoolapp.NewService(store),
		SuperAdmin: superadminapp.NewService(store),
		Clock:      clock,
	})
	mux := http.NewServeMux()
	h.Register(mux)
	return handlerTestServer{
		handler: middleware.Chain(middleware.JWTAuth(jwtIssuer, nil), middleware.StudentAccess())(mux),
	}
}

func TestPrincipalUserUpdateKeepsRoleAndTeacherListIncludesFirstLogin(t *testing.T) {
	server := newSchoolAdminTestServer()
	token := server.login(t, "mudur@atlas.k12.tr", "OtsMudur!2026")

	rec := server.request(http.MethodPost, "/api/v1/principal/teachers", token, map[string]any{
		"email": "yeni.ogretmen@atlas.k12.tr", "firstName": "Yeni", "lastName": "Öğretmen",
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("provision teacher status = %d, body = %s", rec.Code, rec.Body.String())
	}

	list := func() []superadminDomain.UserAccount {
		rec := server.request(http.MethodGet, "/api/v1/principal/teachers", token, nil)
		if rec.Code != http.StatusOK {
			t.Fatalf("teachers status = %d", rec.Code)
		}
		return decodeData[[]superadminDomain.UserAccount](t, rec)
	}
	var fresh superadminDomain.UserAccount
	for _, user := range list() {
		if user.Email == "yeni.ogretmen@atlas.k12.tr" {
			fresh = user
		}
	}
	if fresh.ID == "" {
		t.Fatalf("first_login teacher missing from /principal/teachers")
	}

	rec = server.request(http.MethodPatch, "/api/v1/principal/users/"+fresh.ID, token, map[string]any{
		"email": fresh.Email, "fullName": "Yeni Öğretmen Güncel",
	})
	if rec.Code != http.StatusOK {
		t.Fatalf("update user status = %d, body = %s", rec.Code, rec.Body.String())
	}
	updated := decodeData[superadminDomain.UserAccount](t, rec)
	if updated.Role != "teacher" {
		t.Fatalf("role changed to %q", updated.Role)
	}
}

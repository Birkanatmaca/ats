package handlers

import (
	"encoding/json"
	"net/http"
	"testing"

	homeworkdomain "ots/backend/internal/domain/homework"
)

const (
	testStudentEmail    = "ogrenci@atlas.k12.tr"
	testStudentPassword = "OtsOgrenci!2026"
)

func TestStudentSelfServiceAndIsolation(t *testing.T) {
	server := newHandlerTestServer()
	studentToken := server.login(t, testStudentEmail, testStudentPassword)

	meRec := server.request(http.MethodGet, "/api/v1/student/me", studentToken, nil)
	if meRec.Code != http.StatusOK {
		t.Fatalf("student me status = %d, body = %s", meRec.Code, meRec.Body.String())
	}
	profile := decodeData[map[string]any](t, meRec)
	if profile["studentId"] != "student-2" || profile["classId"] != "class-5a" {
		t.Fatalf("unexpected student profile: %+v", profile)
	}

	for _, path := range []string{"/api/v1/student/schedule", "/api/v1/student/attendance", "/api/v1/student/academic", "/api/v1/student/homework", "/api/v1/announcements", "/api/v1/notifications"} {
		if rec := server.request(http.MethodGet, path, studentToken, nil); rec.Code != http.StatusOK {
			t.Fatalf("student GET %s status = %d, body = %s", path, rec.Code, rec.Body.String())
		}
	}

	// Öğrenci, başka öğrencilerin verisine açılan personel/veli uçlarına ulaşamaz.
	for _, path := range []string{
		"/api/v1/students",
		"/api/v1/observations",
		"/api/v1/classes",
		"/api/v1/teachers",
		"/api/v1/homework/assignments",
		"/api/v1/students/student-1/attendance-summary",
		"/api/v1/students/student-1/academic-summary",
		"/api/v1/guardian/me/students",
		"/api/v1/principal/student-accounts",
		"/api/v1/dashboard/principal/summary",
	} {
		if rec := server.request(http.MethodGet, path, studentToken, nil); rec.Code != http.StatusForbidden {
			t.Fatalf("student GET %s status = %d, want 403", path, rec.Code)
		}
	}

	// Öğrenci olmayan roller öğrenci uçlarını kullanamaz.
	teacherToken := server.login(t, "ogretmen@atlas.k12.tr", "OtsOgretmen!2026")
	if rec := server.request(http.MethodGet, "/api/v1/student/me", teacherToken, nil); rec.Code != http.StatusForbidden {
		t.Fatalf("teacher on student/me status = %d, want 403", rec.Code)
	}
}

func TestHomeworkSubmitGradeLifecycle(t *testing.T) {
	server := newHandlerTestServer()
	teacherToken := server.login(t, "ogretmen@atlas.k12.tr", "OtsOgretmen!2026")
	studentToken := server.login(t, testStudentEmail, testStudentPassword)
	guardianToken := server.login(t, "veli@atlas.k12.tr", "OtsVeli!2026")

	create := func(classID, title string) homeworkdomain.Assignment {
		rec := server.request(http.MethodPost, "/api/v1/homework/assignments", teacherToken, map[string]any{
			"classId": classID, "course": "Matematik", "title": title, "dueDate": testHomeworkDueDate(),
		})
		if rec.Code != http.StatusCreated {
			t.Fatalf("create homework status = %d, body = %s", rec.Code, rec.Body.String())
		}
		return decodeData[homeworkdomain.Assignment](t, rec)
	}
	own := create("class-5a", "Kesirler çalışma kağıdı")
	other := create("class-6b", "Başka sınıfın ödevi")

	// Öğrenci yalnızca kendi sınıfının ödevini görür.
	listRec := server.request(http.MethodGet, "/api/v1/student/homework", studentToken, nil)
	items := decodeData[[]homeworkdomain.StudentAssignment](t, listRec)
	if len(items) != 1 || items[0].Assignment.ID != own.ID || items[0].Status != homeworkdomain.StatusPending {
		t.Fatalf("student homework list = %+v", items)
	}

	// Başka sınıfın ödevine teslim reddedilir.
	if rec := server.request(http.MethodPost, "/api/v1/student/homework/"+other.ID+"/submit", studentToken, map[string]any{"content": "x"}); rec.Code != http.StatusForbidden {
		t.Fatalf("submit to other class status = %d, want 403", rec.Code)
	}

	// İstekteki studentId yok sayılır; teslim oturumdaki öğrenciye yazılır.
	submitRec := server.request(http.MethodPost, "/api/v1/student/homework/"+own.ID+"/submit", studentToken, map[string]any{
		"studentId": "student-1", "content": "Çözümlerim ektedir.",
	})
	if submitRec.Code != http.StatusCreated {
		t.Fatalf("submit status = %d, body = %s", submitRec.Code, submitRec.Body.String())
	}
	submission := decodeData[homeworkdomain.Submission](t, submitRec)
	if submission.StudentID != "student-2" {
		t.Fatalf("submission written for %s, want student-2", submission.StudentID)
	}

	// Öğretmen teslim listesini görür: bir teslim, diğerleri eksik.
	rosterRec := server.request(http.MethodGet, "/api/v1/homework/assignments/"+own.ID+"/submissions", teacherToken, nil)
	if rosterRec.Code != http.StatusOK {
		t.Fatalf("roster status = %d, body = %s", rosterRec.Code, rosterRec.Body.String())
	}
	roster := decodeData[homeworkdomain.AssignmentRoster](t, rosterRec)
	if roster.Summary.Submitted != 1 || roster.Summary.Total < 2 || roster.Summary.Missing != roster.Summary.Total-1 {
		t.Fatalf("unexpected roster summary: %+v", roster.Summary)
	}

	// Öğrenci ve veli değerlendirme yapamaz.
	grade := map[string]any{"score": 85, "feedback": "Güzel çalışma."}
	for name, token := range map[string]string{"student": studentToken, "guardian": guardianToken} {
		if rec := server.request(http.MethodPatch, "/api/v1/homework/submissions/"+submission.ID, token, grade); rec.Code != http.StatusForbidden {
			t.Fatalf("%s grade status = %d, want 403", name, rec.Code)
		}
	}
	if rec := server.request(http.MethodPatch, "/api/v1/homework/submissions/"+submission.ID, teacherToken, map[string]any{"score": 140}); rec.Code != http.StatusBadRequest {
		t.Fatalf("out-of-range score status = %d, want 400", rec.Code)
	}
	gradeRec := server.request(http.MethodPatch, "/api/v1/homework/submissions/"+submission.ID, teacherToken, grade)
	if gradeRec.Code != http.StatusOK {
		t.Fatalf("grade status = %d, body = %s", gradeRec.Code, gradeRec.Body.String())
	}

	// Öğrenci ve veli sonucu görür.
	for name, call := range map[string]struct{ path, token string }{
		"student":  {"/api/v1/student/homework", studentToken},
		"guardian": {"/api/v1/guardian/students/student-2/homework", guardianToken},
	} {
		rec := server.request(http.MethodGet, call.path, call.token, nil)
		if rec.Code != http.StatusOK {
			t.Fatalf("%s homework status = %d, body = %s", name, rec.Code, rec.Body.String())
		}
		got := decodeData[[]homeworkdomain.StudentAssignment](t, rec)
		if len(got) != 1 || got[0].Status != homeworkdomain.StatusGraded || got[0].Submission == nil || got[0].Submission.Score == nil || *got[0].Submission.Score != 85 {
			raw, _ := json.Marshal(got)
			t.Fatalf("%s sees unexpected graded state: %s", name, raw)
		}
	}
	if rec := server.request(http.MethodGet, "/api/v1/guardian/students/student-1/homework", guardianToken, nil); rec.Code != http.StatusForbidden {
		t.Fatalf("guardian foreign student homework status = %d, want 403", rec.Code)
	}

	if rec := server.request(http.MethodDelete, "/api/v1/homework/assignments/"+own.ID, teacherToken, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("delete status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if rec := server.request(http.MethodGet, "/api/v1/homework/assignments/"+own.ID+"/submissions", teacherToken, nil); rec.Code != http.StatusNotFound {
		t.Fatalf("roster after delete status = %d, want 404", rec.Code)
	}
}

func TestPrincipalProvisionsStudentAccount(t *testing.T) {
	server := newHandlerTestServer()
	principalToken := server.login(t, "mudur@atlas.k12.tr", "OtsMudur!2026")
	teacherToken := server.login(t, "ogretmen@atlas.k12.tr", "OtsOgretmen!2026")

	body := map[string]any{"email": "ogrenci.yeni@atlas.k12.tr"}
	if rec := server.request(http.MethodPost, "/api/v1/principal/students/student-1/account", teacherToken, body); rec.Code != http.StatusForbidden {
		t.Fatalf("teacher provision status = %d, want 403", rec.Code)
	}
	if rec := server.request(http.MethodPost, "/api/v1/principal/students/student-1/account", principalToken, map[string]any{"email": "gecersiz"}); rec.Code != http.StatusBadRequest {
		t.Fatalf("invalid email status = %d, want 400", rec.Code)
	}
	rec := server.request(http.MethodPost, "/api/v1/principal/students/student-1/account", principalToken, body)
	if rec.Code != http.StatusCreated {
		t.Fatalf("provision status = %d, body = %s", rec.Code, rec.Body.String())
	}
	result := decodeData[map[string]any](t, rec)
	password, _ := result["temporaryPassword"].(string)
	if password == "" {
		t.Fatalf("expected temporary password, got %+v", result)
	}
	if rec := server.request(http.MethodPost, "/api/v1/principal/students/student-1/account", principalToken, map[string]any{"email": "baska@atlas.k12.tr"}); rec.Code != http.StatusConflict {
		t.Fatalf("second account status = %d, want 409", rec.Code)
	}
	if rec := server.request(http.MethodPost, "/api/v1/principal/students/student-2/account", principalToken, body); rec.Code != http.StatusConflict {
		t.Fatalf("linked student status = %d, want 409", rec.Code)
	}

	newToken := server.completeFirstLogin(t, server.login(t, "ogrenci.yeni@atlas.k12.tr", password))
	meRec := server.request(http.MethodGet, "/api/v1/student/me", newToken, nil)
	if meRec.Code != http.StatusOK {
		t.Fatalf("new student me status = %d, body = %s", meRec.Code, meRec.Body.String())
	}
	if profile := decodeData[map[string]any](t, meRec); profile["studentId"] != "student-1" {
		t.Fatalf("new account linked to %v, want student-1", profile["studentId"])
	}

	accountsRec := server.request(http.MethodGet, "/api/v1/principal/student-accounts", principalToken, nil)
	accounts := decodeData[[]map[string]any](t, accountsRec)
	if len(accounts) != 2 {
		t.Fatalf("expected 2 student accounts, got %+v", accounts)
	}
}

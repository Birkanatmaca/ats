package handlers

import (
	"errors"
	"net/http"
	"strings"

	homeworkapp "ots/backend/internal/app/homework"
	homeworkdomain "ots/backend/internal/domain/homework"
	"ots/backend/internal/domain/identity"
	"ots/backend/internal/platform/httpx"
)

func (h *Handler) registerHomeworkRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/v1/homework/assignments", h.listHomeworkAssignments)
	mux.HandleFunc("POST /api/v1/homework/assignments", h.createHomeworkAssignment)
	mux.HandleFunc("GET /api/v1/homework/assignments/{id}", h.getHomeworkAssignment)
	mux.HandleFunc("DELETE /api/v1/homework/assignments/{id}", h.deleteHomeworkAssignment)
	mux.HandleFunc("POST /api/v1/homework/assignments/{id}/submit", h.submitHomeworkAssignment)
	mux.HandleFunc("GET /api/v1/homework/assignments/{id}/submissions", h.homeworkAssignmentRoster)
	mux.HandleFunc("PATCH /api/v1/homework/submissions/{id}", h.gradeHomeworkSubmission)
	mux.HandleFunc("PATCH /api/v1/homework/assignments/{id}/checks", h.saveHomeworkChecks)
	mux.HandleFunc("GET /api/v1/guardian/students/{studentId}/homework", h.guardianStudentHomework)
}

func (h *Handler) createHomeworkAssignment(w http.ResponseWriter, r *http.Request) {
	if h.homework == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "HOMEWORK_DISABLED", "Ödev servisi aktif değil.", nil)
		return
	}
	principal, ok := requirePrincipalRole(w, r, identity.RoleTeacher, identity.RolePrincipal)
	if !ok {
		return
	}
	var input homeworkdomain.CreateAssignmentInput
	if err := httpx.DecodeJSON(r, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Ödev girdisi okunamadı.", nil)
		return
	}
	item, err := h.homework.CreateAssignment(r.Context(), principal.TenantID, principal.UserID, input)
	if errors.Is(err, homeworkapp.ErrForbidden) {
		httpx.WriteError(w, http.StatusForbidden, "FORBIDDEN", "Öğretmen yalnızca kendi sınıfı için ödev oluşturabilir.", nil)
		return
	}
	if errors.Is(err, homeworkapp.ErrDueDateOutOfRange) {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Son teslim tarihi en fazla 7 gün geçmişte ve en fazla 1 yıl ileride olabilir.", nil)
		return
	}
	if errors.Is(err, homeworkapp.ErrInvalidInput) {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "classId, title ve dueDate zorunludur (YYYY-MM-DD).", nil)
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "HOMEWORK_CREATE_FAILED", "Ödev oluşturulamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, item, nil)
}

func (h *Handler) listHomeworkAssignments(w http.ResponseWriter, r *http.Request) {
	if h.homework == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "HOMEWORK_DISABLED", "Ödev servisi aktif değil.", nil)
		return
	}
	principal, ok := requirePrincipalRole(w, r, identity.RoleTeacher, identity.RolePrincipal, identity.RoleSystemAdmin, identity.RoleGuardian)
	if !ok {
		return
	}
	classID := strings.TrimSpace(r.URL.Query().Get("classId"))
	if principal.Role == identity.RoleGuardian {
		studentID := strings.TrimSpace(r.URL.Query().Get("studentId"))
		if h.guardian == nil || studentID == "" || !h.guardian.HasStudent(r.Context(), principal.TenantID, principal.UserID, studentID) {
			httpx.WriteError(w, http.StatusForbidden, "FORBIDDEN", "Veli yalnızca bağlı öğrencilerini görüntüleyebilir.", nil)
			return
		}
		studentClassID, found := h.homework.StudentCurrentClassID(r.Context(), principal.TenantID, studentID)
		if !found {
			httpx.WriteJSON(w, http.StatusOK, []homeworkdomain.Assignment{}, nil)
			return
		}
		classID = studentClassID
	}
	var items []homeworkdomain.Assignment
	var err error
	if principal.Role == identity.RoleGuardian {
		items, err = h.homework.ListAssignments(r.Context(), principal.TenantID, classID)
		for index := range items {
			// Sınıf geneli sayılar veliyle paylaşılmaz.
			items[index].SubmissionCount, items[index].GradedCount, items[index].StudentCount = 0, 0, 0
		}
	} else {
		items, err = h.homework.ListAssignmentsForStaff(r.Context(), principal.TenantID, homeworkActor(principal), classID)
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "HOMEWORK_LIST_FAILED", "Ödev listesi alınamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, items, nil)
}

func (h *Handler) getHomeworkAssignment(w http.ResponseWriter, r *http.Request) {
	if h.homework == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "HOMEWORK_DISABLED", "Ödev servisi aktif değil.", nil)
		return
	}
	principal, ok := requirePrincipalRole(w, r, identity.RoleTeacher, identity.RolePrincipal, identity.RoleSystemAdmin, identity.RoleGuardian)
	if !ok {
		return
	}
	if principal.Role == identity.RoleTeacher && !h.homework.CanManageAssignment(r.Context(), principal.TenantID, homeworkActor(principal), r.PathValue("id")) {
		httpx.WriteError(w, http.StatusNotFound, "HOMEWORK_NOT_FOUND", "Ödev bulunamadı.", nil)
		return
	}
	if principal.Role == identity.RoleGuardian {
		studentID := strings.TrimSpace(r.URL.Query().Get("studentId"))
		if h.guardian == nil || studentID == "" || !h.guardian.HasStudent(r.Context(), principal.TenantID, principal.UserID, studentID) {
			httpx.WriteError(w, http.StatusForbidden, "FORBIDDEN", "Veli yalnızca bağlı öğrencilerinin ödevlerini görüntüleyebilir.", nil)
			return
		}
		if !h.homework.StudentCanAccessAssignment(r.Context(), principal.TenantID, studentID, r.PathValue("id")) {
			httpx.WriteError(w, http.StatusForbidden, "FORBIDDEN", "Veli yalnızca bağlı öğrencilerinin ödevlerini görüntüleyebilir.", nil)
			return
		}
	}
	item, err := h.homework.GetAssignment(r.Context(), principal.TenantID, r.PathValue("id"))
	if errors.Is(err, homeworkapp.ErrNotFound) {
		httpx.WriteError(w, http.StatusNotFound, "HOMEWORK_NOT_FOUND", "Ödev bulunamadı.", nil)
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "HOMEWORK_GET_FAILED", "Ödev okunamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, item, nil)
}

func (h *Handler) submitHomeworkAssignment(w http.ResponseWriter, r *http.Request) {
	if h.homework == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "HOMEWORK_DISABLED", "Ödev servisi aktif değil.", nil)
		return
	}
	principal, ok := requireGuardian(w, r)
	if !ok {
		return
	}
	var input homeworkdomain.SubmitAssignmentInput
	if err := httpx.DecodeJSON(r, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Teslim girdisi okunamadı.", nil)
		return
	}
	input.StudentID = strings.TrimSpace(input.StudentID)
	if input.StudentID == "" {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "studentId zorunludur.", nil)
		return
	}
	if h.guardian == nil || !h.guardian.HasStudent(r.Context(), principal.TenantID, principal.UserID, input.StudentID) {
		httpx.WriteError(w, http.StatusForbidden, "FORBIDDEN", "Veli yalnızca bağlı öğrencisi adına teslim yapabilir.", nil)
		return
	}
	h.writeHomeworkSubmission(w, r, principal, r.PathValue("id"), input)
}

func (h *Handler) writeHomeworkSubmission(w http.ResponseWriter, r *http.Request, principal identity.Principal, assignmentID string, input homeworkdomain.SubmitAssignmentInput) {
	if len(input.Content) > 10000 {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Teslim metni en fazla 10.000 karakter olabilir.", nil)
		return
	}
	// Dosya ekleri bu fazda kapalı: fileKey istemciden kabul edilmez.
	input.FileKey = ""
	submission, err := h.homework.SubmitAssignment(r.Context(), principal.TenantID, assignmentID, input.StudentID, input)
	if errors.Is(err, homeworkdomain.ErrSubmissionGraded) {
		httpx.WriteError(w, http.StatusConflict, "HOMEWORK_ALREADY_GRADED", "Bu ödev notlandığı için yeniden teslim edilemez.", nil)
		return
	}
	if errors.Is(err, homeworkapp.ErrInvalidInput) {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Teslim metni boş olamaz.", nil)
		return
	}
	if errors.Is(err, homeworkapp.ErrForbidden) {
		httpx.WriteError(w, http.StatusForbidden, "FORBIDDEN", "Öğrenci yalnızca kendi sınıf ödevine teslim yapabilir.", nil)
		return
	}
	if errors.Is(err, homeworkapp.ErrNotFound) {
		httpx.WriteError(w, http.StatusNotFound, "HOMEWORK_NOT_FOUND", "Ödev bulunamadı.", nil)
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "HOMEWORK_SUBMIT_FAILED", "Ödev teslim edilemedi.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, submission, nil)
}

func homeworkActor(principal identity.Principal) homeworkapp.Actor {
	return homeworkapp.Actor{
		UserID: principal.UserID,
		Admin:  principal.Role == identity.RolePrincipal || principal.Role == identity.RoleSystemAdmin,
	}
}

func (h *Handler) requireHomeworkStaff(w http.ResponseWriter, r *http.Request) (identity.Principal, bool) {
	if h.homework == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "HOMEWORK_DISABLED", "Ödev servisi aktif değil.", nil)
		return identity.Principal{}, false
	}
	return requirePrincipalRole(w, r, identity.RoleTeacher, identity.RolePrincipal, identity.RoleSystemAdmin)
}

func (h *Handler) deleteHomeworkAssignment(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireHomeworkStaff(w, r)
	if !ok {
		return
	}
	err := h.homework.DeleteAssignment(r.Context(), principal.TenantID, homeworkActor(principal), r.PathValue("id"))
	if errors.Is(err, homeworkapp.ErrNotFound) {
		httpx.WriteError(w, http.StatusNotFound, "HOMEWORK_NOT_FOUND", "Ödev bulunamadı.", nil)
		return
	}
	if errors.Is(err, homeworkapp.ErrForbidden) {
		httpx.WriteError(w, http.StatusForbidden, "FORBIDDEN", "Yalnızca kendi verdiğiniz ödevi silebilirsiniz.", nil)
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "HOMEWORK_DELETE_FAILED", "Ödev silinemedi.", nil)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) homeworkAssignmentRoster(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireHomeworkStaff(w, r)
	if !ok {
		return
	}
	roster, err := h.homework.Roster(r.Context(), principal.TenantID, homeworkActor(principal), r.PathValue("id"))
	if errors.Is(err, homeworkapp.ErrNotFound) || errors.Is(err, homeworkapp.ErrForbidden) {
		httpx.WriteError(w, http.StatusNotFound, "HOMEWORK_NOT_FOUND", "Ödev bulunamadı.", nil)
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "HOMEWORK_ROSTER_FAILED", "Teslim listesi alınamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, roster, nil)
}

func (h *Handler) gradeHomeworkSubmission(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireHomeworkStaff(w, r)
	if !ok {
		return
	}
	var input homeworkdomain.GradeSubmissionInput
	if err := httpx.DecodeJSON(r, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Değerlendirme girdisi okunamadı.", nil)
		return
	}
	submission, err := h.homework.GradeSubmission(r.Context(), principal.TenantID, homeworkActor(principal), r.PathValue("id"), input)
	if errors.Is(err, homeworkapp.ErrInvalidInput) {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Puan 0-100 arasında olmalı; puan veya geri bildirimden en az biri girilmelidir.", nil)
		return
	}
	if errors.Is(err, homeworkapp.ErrNotFound) || errors.Is(err, homeworkapp.ErrForbidden) {
		httpx.WriteError(w, http.StatusNotFound, "HOMEWORK_SUBMISSION_NOT_FOUND", "Teslim bulunamadı.", nil)
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "HOMEWORK_GRADE_FAILED", "Teslim değerlendirilemedi.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, submission, nil)
}

// saveHomeworkChecks öğretmenin sınıfta yaptığı ödev kontrolünü (tamamlandı / yarım / yapılmadı + not) kaydeder.
func (h *Handler) saveHomeworkChecks(w http.ResponseWriter, r *http.Request) {
	principal, ok := h.requireHomeworkStaff(w, r)
	if !ok {
		return
	}
	var input homeworkdomain.SaveChecksInput
	if err := httpx.DecodeJSON(r, &input); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Ödev kontrolü okunamadı.", nil)
		return
	}
	roster, err := h.homework.SaveChecks(r.Context(), principal.TenantID, homeworkActor(principal), r.PathValue("id"), input)
	if errors.Is(err, homeworkapp.ErrInvalidInput) {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "En az bir öğrenci için durum seçin; durum tamamlandı, yarım ya da yapılmadı olmalı ve not 500 karakteri geçmemeli.", nil)
		return
	}
	if errors.Is(err, homeworkapp.ErrNotFound) || errors.Is(err, homeworkapp.ErrForbidden) {
		httpx.WriteError(w, http.StatusNotFound, "HOMEWORK_NOT_FOUND", "Ödev bulunamadı.", nil)
		return
	}
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "HOMEWORK_CHECK_FAILED", "Ödev kontrolü kaydedilemedi.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, roster, nil)
}

func (h *Handler) guardianStudentHomework(w http.ResponseWriter, r *http.Request) {
	if h.homework == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "HOMEWORK_DISABLED", "Ödev servisi aktif değil.", nil)
		return
	}
	principal, ok := requireGuardian(w, r)
	if !ok {
		return
	}
	studentID := strings.TrimSpace(r.PathValue("studentId"))
	if h.guardian == nil || !h.guardian.HasStudent(r.Context(), principal.TenantID, principal.UserID, studentID) {
		httpx.WriteError(w, http.StatusForbidden, "FORBIDDEN", "Bu öğrenciye erişim yetkiniz yok.", nil)
		return
	}
	items, err := h.homework.StudentAssignments(r.Context(), principal.TenantID, studentID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "HOMEWORK_LIST_FAILED", "Ödev listesi alınamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, items, nil)
}

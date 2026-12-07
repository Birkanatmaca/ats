package handlers

import (
	"context"
	"net/http"
	"strings"

	"ots/backend/internal/domain/delegation"
	"ots/backend/internal/domain/identity"
	schooldomain "ots/backend/internal/domain/school"
	"ots/backend/internal/platform/httpx"
)

// DelegationStore, öğretmenlere devredilen sayfa yetkilerinin saklandığı yerdir.
type DelegationStore interface {
	ListTeacherPages(ctx context.Context, tenantID, userID string) ([]string, error)
	SetTeacherPages(ctx context.Context, tenantID, userID, grantedBy string, pages []string) error
}

type teacherPagesResponse struct {
	// Pages bu öğretmene verilmiş sayfalar.
	Pages []string `json:"pages"`
	// Available müdürün devredebileceği tüm sayfalar.
	Available []string `json:"available"`
}

func (h *Handler) registerDelegationRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/v1/me/pages", h.myDelegatedPages)
	mux.HandleFunc("GET /api/v1/principal/teachers/{teacherId}/pages", h.teacherDelegatedPages)
	mux.HandleFunc("PUT /api/v1/principal/teachers/{teacherId}/pages", h.setTeacherDelegatedPages)
	// Personel de aynı sayfa yetkilerini alabilir.
	mux.HandleFunc("GET /api/v1/principal/staff/{teacherId}/pages", h.teacherDelegatedPages)
	mux.HandleFunc("PUT /api/v1/principal/staff/{teacherId}/pages", h.setTeacherDelegatedPages)
}

func pagesOrEmpty(pages []string) []string {
	if pages == nil {
		return []string{}
	}
	return pages
}

// myDelegatedPages oturumdaki kullanıcıya devredilmiş sayfaları döndürür; öğretmen değilse boştur.
func (h *Handler) myDelegatedPages(w http.ResponseWriter, r *http.Request) {
	principal, ok := requirePrincipal(w, r)
	if !ok {
		return
	}
	if h.delegation == nil || (principal.Role != identity.RoleTeacher && principal.Role != identity.RoleStaff) {
		httpx.WriteJSON(w, http.StatusOK, teacherPagesResponse{Pages: []string{}, Available: delegation.Pages}, nil)
		return
	}
	pages, err := h.delegation.ListTeacherPages(r.Context(), principal.TenantID, principal.UserID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "PAGES_FAILED", "Sayfa yetkileri okunamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, teacherPagesResponse{Pages: pagesOrEmpty(pages), Available: delegation.Pages}, nil)
}

// requireDelegator yalnızca gerçek müdür ve sistem yöneticisini geçirir.
// Devredilmiş yetkiyle çalışan öğretmen başkasına yetki veremez.
func requireDelegator(w http.ResponseWriter, r *http.Request) (identity.Principal, bool) {
	principal, ok := requirePrincipalRole(w, r, identity.RolePrincipal, identity.RoleSystemAdmin)
	if !ok {
		return identity.Principal{}, false
	}
	if principal.Delegated {
		httpx.WriteError(w, http.StatusForbidden, "FORBIDDEN", "Sayfa yetkisini yalnızca müdür verebilir.", nil)
		return identity.Principal{}, false
	}
	return principal, true
}

// tenantTeacher hedef kullanıcının bu kurumda aktif bir öğretmen ya da personel olduğunu doğrular.
func (h *Handler) tenantTeacher(r *http.Request, tenantID, userID string) (bool, error) {
	users, err := h.superAdmin.InstitutionUsers(r.Context(), tenantID)
	if err != nil {
		return false, err
	}
	for _, user := range users {
		if user.ID == userID {
			delegable := user.Role == string(identity.RoleTeacher) || user.Role == string(identity.RoleStaff)
			return delegable && user.Status != "passive", nil
		}
	}
	return false, nil
}

func (h *Handler) teacherDelegatedPages(w http.ResponseWriter, r *http.Request) {
	principal, ok := requireDelegator(w, r)
	if !ok {
		return
	}
	teacherID := strings.TrimSpace(r.PathValue("teacherId"))
	if h.delegation == nil || teacherID == "" {
		httpx.WriteJSON(w, http.StatusOK, teacherPagesResponse{Pages: []string{}, Available: delegation.Pages}, nil)
		return
	}
	pages, err := h.delegation.ListTeacherPages(r.Context(), principal.TenantID, teacherID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "PAGES_FAILED", "Sayfa yetkileri okunamadı.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, teacherPagesResponse{Pages: pagesOrEmpty(pages), Available: delegation.Pages}, nil)
}

func (h *Handler) setTeacherDelegatedPages(w http.ResponseWriter, r *http.Request) {
	principal, ok := requireDelegator(w, r)
	if !ok {
		return
	}
	if h.delegation == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "PAGES_UNAVAILABLE", "Sayfa yetkileri şu an kullanılamıyor.", nil)
		return
	}
	teacherID := strings.TrimSpace(r.PathValue("teacherId"))
	var input struct {
		Pages []string `json:"pages"`
	}
	if err := httpx.DecodeJSON(r, &input); err != nil || teacherID == "" {
		httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Sayfa yetkileri okunamadı.", nil)
		return
	}
	for _, page := range input.Pages {
		if !delegation.IsValidPage(strings.TrimSpace(page)) {
			httpx.WriteError(w, http.StatusBadRequest, "VALIDATION_ERROR", "Bilinmeyen sayfa: "+page, nil)
			return
		}
	}
	isTeacher, err := h.tenantTeacher(r, principal.TenantID, teacherID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "PAGES_FAILED", "Öğretmen doğrulanamadı.", nil)
		return
	}
	if !isTeacher {
		httpx.WriteError(w, http.StatusNotFound, "TEACHER_NOT_FOUND", "Bu kurumda böyle bir aktif öğretmen ya da personel yok.", nil)
		return
	}
	pages := delegation.Normalize(input.Pages)
	if err := h.delegation.SetTeacherPages(r.Context(), principal.TenantID, teacherID, principal.UserID, pages); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "PAGES_SAVE_FAILED", "Sayfa yetkileri kaydedilemedi.", nil)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, teacherPagesResponse{Pages: pages, Available: delegation.Pages}, nil)
}

// minimalRosterForDelegation, devredilmiş istekte öğrenci kişisel verisi gerekmiyorsa okul listesindeki
// öğrencileri seçim listesi için gereken asgari alanlara (kimlik, ad, sınıf/şube, okul no, durum) indirger.
// Doğum tarihi, cinsiyet, veli adı ve veli telefonu yalnızca öğrenci verisi gerektiren sayfalarda döner.
func minimalRosterForDelegation(ctx context.Context, principal identity.Principal, roster schooldomain.PrincipalRoster) schooldomain.PrincipalRoster {
	if !principal.Delegated {
		return roster
	}
	if info, ok := delegation.InfoFromContext(ctx); ok && delegation.AllowsFullStudentPII(info) {
		return roster
	}
	students := make([]schooldomain.PrincipalRosterStudent, 0, len(roster.Students))
	for _, student := range roster.Students {
		students = append(students, schooldomain.PrincipalRosterStudent{
			ID:           student.ID,
			ClassID:      student.ClassID,
			SectionID:    student.SectionID,
			SchoolNumber: student.SchoolNumber,
			FirstName:    student.FirstName,
			LastName:     student.LastName,
			Status:       student.Status,
			CreatedAt:    student.CreatedAt,
		})
	}
	roster.Students = students
	return roster
}

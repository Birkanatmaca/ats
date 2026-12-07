package announcement

import "strings"

// Hedef kitle kuralları (teslim ve görünürlük aynı kurala uyar):
//   - "all" hedefi varsa kurumdaki herkes.
//   - "user" hedefi doğrudan o kullanıcı.
//   - Yalnızca rol hedefi: o role sahip herkes.
//   - Yalnızca kapsam hedefi (sınıf/şube/öğrenci): sınıftaki öğrenciler + velileri
//     + yayınlanmış programa göre o sınıfa derse giren öğretmenler; öğrenci hedefinde
//     öğrencinin kendisi + velileri.
//   - Rol + kapsam birlikte: kapsam ilişkili roller (veli/öğrenci/öğretmen) kapsamı
//     daraltır (ör. "Veliler" + 5/A = yalnızca 5/A velileri). Kapsamla ilişkisi olmayan
//     roller (rehberlik, şoför, personel...) rol bazında tüm kuruma gider.

const (
	RoleGuardian = "guardian"
	RoleStudent  = "student"
	RoleTeacher  = "teacher"
)

// allowedAudienceRoles duyuru hedefi olarak kabul edilen rol kodlarıdır.
var allowedAudienceRoles = map[string]struct{}{
	"system_admin": {},
	"principal":    {},
	"guidance":     {},
	"teacher":      {},
	"driver":       {},
	"staff":        {},
	"guardian":     {},
	"student":      {},
}

// IsAllowedAudienceRole rol kodunun duyuru hedefi olarak geçerli olup olmadığını söyler.
func IsAllowedAudienceRole(role string) bool {
	_, ok := allowedAudienceRoles[role]
	return ok
}

// IsScopedRole sınıf/öğrenci kapsamıyla ilişkilendirilebilen rolleri belirtir.
func IsScopedRole(role string) bool {
	return role == RoleGuardian || role == RoleStudent || role == RoleTeacher
}

// AudiencePlan hedef listesinin teslim/görünürlük için ayrıştırılmış halidir.
type AudiencePlan struct {
	All         bool
	UserIDs     []string
	ScopedRoles []string // veli/öğrenci/öğretmen rol seçimleri
	GlobalRoles []string // kapsamdan bağımsız roller
	ClassIDs    []string // sınıf ve şube hedefleri (şube → sınıf)
	StudentIDs  []string
}

// PlanAudiences hedefleri kurallara göre ayrıştırır.
func PlanAudiences(audiences []AudienceTarget) AudiencePlan {
	var plan AudiencePlan
	for _, audience := range audiences {
		id := strings.TrimSpace(audience.ID)
		switch audience.Type {
		case AudienceAll:
			plan.All = true
		case AudienceUser:
			if id != "" {
				plan.UserIDs = appendUnique(plan.UserIDs, id)
			}
		case AudienceRole:
			if audience.Role == "" {
				continue
			}
			if IsScopedRole(audience.Role) {
				plan.ScopedRoles = appendUnique(plan.ScopedRoles, audience.Role)
			} else {
				plan.GlobalRoles = appendUnique(plan.GlobalRoles, audience.Role)
			}
		case AudienceClass:
			if id != "" {
				plan.ClassIDs = appendUnique(plan.ClassIDs, id)
			}
		case AudienceSection:
			if id != "" {
				plan.ClassIDs = appendUnique(plan.ClassIDs, SectionClassID(id))
			}
		case AudienceStudent:
			if id != "" {
				plan.StudentIDs = appendUnique(plan.StudentIDs, id)
			}
		}
	}
	return plan
}

// HasScope sınıf/şube/öğrenci hedefi olup olmadığını söyler.
func (p AudiencePlan) HasScope() bool {
	return len(p.ClassIDs) > 0 || len(p.StudentIDs) > 0
}

// RoleWideRoles kurum genelinde rol bazında hedeflenen rolleri döner.
func (p AudiencePlan) RoleWideRoles() []string {
	if p.HasScope() {
		return p.GlobalRoles
	}
	out := make([]string, 0, len(p.ScopedRoles)+len(p.GlobalRoles))
	out = append(out, p.ScopedRoles...)
	return append(out, p.GlobalRoles...)
}

// ScopeRelations kapsam hedeflerine hangi ilişkiler üzerinden ulaşılacağını döner.
// Kapsam ilişkili rol seçilmemişse öğrenci + veli + öğretmen hepsi dahildir.
func (p AudiencePlan) ScopeRelations() (students, guardians, teachers bool) {
	if !p.HasScope() {
		return false, false, false
	}
	if len(p.ScopedRoles) == 0 {
		return true, true, true
	}
	for _, role := range p.ScopedRoles {
		switch role {
		case RoleStudent:
			students = true
		case RoleGuardian:
			guardians = true
		case RoleTeacher:
			teachers = true
		}
	}
	return students, guardians, teachers
}

// MatchesAudience kullanıcının duyuru hedef kitlesinde olup olmadığını belirler.
func MatchesAudience(ctx UserTargetContext, audiences []AudienceTarget) bool {
	if len(audiences) == 0 {
		return false
	}
	plan := PlanAudiences(audiences)
	if plan.All {
		return true
	}
	if ctx.UserID != "" && containsString(plan.UserIDs, ctx.UserID) {
		return true
	}
	for _, role := range plan.RoleWideRoles() {
		if containsString(ctx.RoleCodes, role) {
			return true
		}
	}
	if !plan.HasScope() {
		return false
	}
	withStudents, withGuardians, withTeachers := plan.ScopeRelations()
	if withStudents {
		for _, studentID := range ctx.OwnStudentIDs {
			if studentInScope(plan, studentID, ctx.StudentClassIDs[studentID]) {
				return true
			}
		}
	}
	if withGuardians {
		for _, studentID := range ctx.GuardianStudentIDs {
			if studentInScope(plan, studentID, ctx.StudentClassIDs[studentID]) {
				return true
			}
		}
	}
	if withTeachers {
		for _, classID := range ctx.TaughtClassIDs {
			if containsString(plan.ClassIDs, classID) {
				return true
			}
		}
	}
	return false
}

func studentInScope(plan AudiencePlan, studentID, classID string) bool {
	if containsString(plan.StudentIDs, studentID) {
		return true
	}
	return classID != "" && containsString(plan.ClassIDs, classID)
}

func containsString(items []string, value string) bool {
	for _, item := range items {
		if item == value {
			return true
		}
	}
	return false
}

func appendUnique(items []string, value string) []string {
	if containsString(items, value) {
		return items
	}
	return append(items, value)
}

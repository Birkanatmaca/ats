package school

import (
	"strings"
	"sync"
)

const (
	ModuleScheduling = "scheduling"
	ModuleAttendance = "attendance"
	ModuleGuidance   = "guidance"
	ModuleTransport  = "transport"
	ModuleBilling    = "billing"
)

func DefaultEnabledModules() []string {
	return []string{
		ModuleScheduling,
		ModuleAttendance,
		ModuleGuidance,
		ModuleTransport,
		ModuleBilling,
	}
}

func HasModule(modules []string, name string) bool {
	for _, item := range modules {
		if item == name {
			return true
		}
	}
	return false
}

// Askıya alınan modüller: kod ve veri yerinde durur, ama platform genelinde kapalıdır.
// Kurum bazındaki aç/kapa ayarından bağımsızdır; SUSPENDED_MODULES ortam değişkeniyle
// yönetilir ve yeniden açmak için kod değişikliği gerekmez.
var (
	suspendedMu      sync.RWMutex
	suspendedModules = map[string]bool{}
)

// SetSuspendedModules askıdaki modül listesini baştan kurar. Bilinmeyen adlar yok sayılır.
func SetSuspendedModules(modules []string) {
	next := map[string]bool{}
	for _, item := range modules {
		name := strings.ToLower(strings.TrimSpace(item))
		if HasModule(DefaultEnabledModules(), name) {
			next[name] = true
		}
	}
	suspendedMu.Lock()
	suspendedModules = next
	suspendedMu.Unlock()
}

// SuspendedModules askıdaki modülleri sabit sırada döndürür.
func SuspendedModules() []string {
	suspendedMu.RLock()
	defer suspendedMu.RUnlock()
	out := make([]string, 0, len(suspendedModules))
	for _, name := range DefaultEnabledModules() {
		if suspendedModules[name] {
			out = append(out, name)
		}
	}
	return out
}

func IsModuleSuspended(name string) bool {
	suspendedMu.RLock()
	defer suspendedMu.RUnlock()
	return suspendedModules[name]
}

// ActiveModules listeden askıdaki modülleri çıkarır.
func ActiveModules(modules []string) []string {
	out := make([]string, 0, len(modules))
	for _, item := range modules {
		if !IsModuleSuspended(item) {
			out = append(out, item)
		}
	}
	return out
}

// WithSuspendedModules askıdaki modülleri listeye geri ekler; böylece askı kalktığında
// kurumun ayarı kaybolmuş olmaz.
func WithSuspendedModules(modules []string) []string {
	out := append([]string(nil), modules...)
	for _, name := range SuspendedModules() {
		if !HasModule(out, name) {
			out = append(out, name)
		}
	}
	return out
}

// RoleModule yalnızca tek bir modül için var olan rollerin modülünü döndürür.
func RoleModule(role string) string {
	switch role {
	case "guidance":
		return ModuleGuidance
	case "driver":
		return ModuleTransport
	default:
		return ""
	}
}

func IsRoleSuspended(role string) bool {
	module := RoleModule(role)
	return module != "" && IsModuleSuspended(module)
}

// PathModule bir API yolunun hangi modüle ait olduğunu döndürür (yoksa boş).
func PathModule(path string) string {
	guardianStudent := strings.HasPrefix(path, "/api/v1/guardian/students/")
	switch {
	case strings.HasPrefix(path, "/api/v1/guidance/"),
		strings.HasPrefix(path, "/api/v1/reports/guidance-"),
		guardianStudent && strings.HasSuffix(path, "/guidance-updates"),
		strings.HasPrefix(path, "/api/v1/mobile/guardian/students/") && strings.HasSuffix(path, "/guidance"):
		return ModuleGuidance
	case strings.HasPrefix(path, "/api/v1/services/"),
		strings.HasPrefix(path, "/api/v1/driver/"),
		path == "/api/v1/principal/service-drivers",
		path == "/api/v1/reports/service-trip",
		guardianStudent && (strings.HasSuffix(path, "/service") || strings.Contains(path, "/service/")):
		return ModuleTransport
	default:
		return ""
	}
}

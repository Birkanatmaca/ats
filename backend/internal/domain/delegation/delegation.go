// Package delegation, müdürün öğretmenlere devrettiği sayfa yetkilerini tanımlar.
//
// Müdür her işi kendisi yürütemez; seçtiği öğretmene belirli yönetim sayfalarını açar
// (ör. tahsilat, veliler). Yetki sayfa bazındadır ve yalnızca o sayfanın uçlarını kapsar.
package delegation

import (
	"net/http"
	"sort"
	"strings"
)

const (
	PageStudents      = "students"
	PageGuardians     = "guardians"
	PageBilling       = "billing"
	PageSchedule      = "schedule"
	PageLife          = "life"
	PageAnnouncements = "announcements"
)

// Pages devredilebilen sayfaların tam listesidir. Öğretmen yönetimi ve yetki verme
// bilinçli olarak listede yoktur: yetkiyi yalnızca müdür verir.
var Pages = []string{PageStudents, PageGuardians, PageBilling, PageSchedule, PageLife, PageAnnouncements}

// pagePrefixes her sayfanın tüm metotlarıyla açıldığı uç önekleridir.
var pagePrefixes = map[string][]string{
	PageStudents: {
		"/api/v1/students",
		"/api/v1/classes",
		"/api/v1/principal/school/roster",
		"/api/v1/principal/students/",
		"/api/v1/principal/student-accounts",
	},
	PageGuardians:     {"/api/v1/principal/guardians"},
	PageBilling:       {"/api/v1/billing/"},
	PageSchedule:      {"/api/v1/schedules/", "/api/v1/scheduling/"},
	PageLife:          {"/api/v1/life/"},
	PageAnnouncements: {"/api/v1/announcements", "/api/v1/announcement-templates"},
}

// lookupPaths, devredilen sayfaların seçim listeleri için ihtiyaç duyduğu salt okunur uçlardır
// (öğrenci, sınıf, öğretmen listesi). En az bir yetkisi olan öğretmen bunları okuyabilir.
var lookupPaths = map[string]bool{
	"/api/v1/students":                true,
	"/api/v1/classes":                 true,
	"/api/v1/principal/school/roster": true,
	"/api/v1/principal/teachers":      true,
}

// IsValidPage bilinen bir sayfa anahtarı mı?
func IsValidPage(page string) bool {
	_, ok := pagePrefixes[page]
	return ok
}

// Normalize bilinmeyen ve yinelenen anahtarları ayıklar, sonucu sıralı döndürür.
func Normalize(pages []string) []string {
	seen := map[string]bool{}
	out := make([]string, 0, len(pages))
	for _, page := range pages {
		page = strings.TrimSpace(page)
		if !IsValidPage(page) || seen[page] {
			continue
		}
		seen[page] = true
		out = append(out, page)
	}
	sort.Strings(out)
	return out
}

func matchesPrefix(path, prefix string) bool {
	if strings.HasSuffix(prefix, "/") {
		return strings.HasPrefix(path, prefix)
	}
	return path == prefix || strings.HasPrefix(path, prefix+"/")
}

// Grants, verilen yetkilerle bu isteğin müdür yetkisiyle yürütülüp yürütülemeyeceğini söyler.
func Grants(pages []string, method, path string) bool {
	if len(pages) == 0 {
		return false
	}
	// "/api/v1/x/../y" gibi yollarla önek eşleşmesinin aşılmasını engelle.
	if strings.Contains(path, "..") || strings.Contains(path, "//") {
		return false
	}
	for _, page := range pages {
		for _, prefix := range pagePrefixes[page] {
			if matchesPrefix(path, prefix) {
				return true
			}
		}
	}
	if (method == http.MethodGet || method == http.MethodHead) && lookupPaths[path] {
		return true
	}
	return false
}

// CouldGrant, bu yol herhangi bir yetkiyle açılabiliyor mu? Açılamıyorsa yetki sorgusu hiç yapılmaz.
func CouldGrant(method, path string) bool {
	return Grants(Pages, method, path)
}

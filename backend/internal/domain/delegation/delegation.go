// Package delegation, müdürün öğretmenlere devrettiği sayfa yetkilerini tanımlar.
//
// Müdür her işi kendisi yürütemez; seçtiği öğretmene belirli yönetim sayfalarını açar
// (ör. tahsilat, veliler). Yetki sayfa bazındadır ve yalnızca o sayfanın uçlarını kapsar.
package delegation

import (
	"context"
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

// lookupPaths, devredilen sayfaların seçim listeleri için ihtiyaç duyduğu salt okunur uçlardır.
// Her uç yalnızca ona gerçekten ihtiyaç duyan sayfalara açılır. Tam öğrenci listesi
// (/api/v1/students) burada yoktur: yalnızca "students" sayfası yetkisiyle (önek) açılır.
// Okul listesi (roster) devredilmiş isteklerde, öğrenci kişisel verisi gerektirmeyen sayfalar
// için asgari izdüşümle döner (bkz. NeedsStudentPII).
var lookupPaths = map[string][]string{
	"/api/v1/classes":                 {PageGuardians, PageBilling, PageSchedule, PageLife, PageAnnouncements},
	"/api/v1/principal/school/roster": {PageGuardians, PageBilling, PageSchedule, PageLife, PageAnnouncements},
	"/api/v1/principal/teachers":      {PageSchedule, PageLife, PageAnnouncements},
}

// studentPIIPages, öğrencinin doğum tarihi, veli telefonu gibi kişisel verilerine
// gerçekten ihtiyaç duyan sayfalardır.
var studentPIIPages = map[string]bool{PageStudents: true, PageGuardians: true, PageBilling: true}

// NeedsStudentPII, verilen yetkilerden biri öğrencinin tam kişisel verisini gerektiriyor mu?
func NeedsStudentPII(pages []string) bool {
	for _, page := range pages {
		if studentPIIPages[page] {
			return true
		}
	}
	return false
}

// Info, devredilmiş isteğin asıl rolünü ve dayandığı sayfa yetkilerini taşır.
type Info struct {
	OriginalRole string
	Pages        []string
}

type infoContextKey struct{}

// WithInfo, devredilmiş isteğin bilgisini bağlama ekler.
func WithInfo(ctx context.Context, info Info) context.Context {
	info.Pages = append([]string(nil), info.Pages...)
	return context.WithValue(ctx, infoContextKey{}, info)
}

// InfoFromContext, devredilmiş isteğin bilgisini döner.
func InfoFromContext(ctx context.Context) (Info, bool) {
	info, ok := ctx.Value(infoContextKey{}).(Info)
	return info, ok
}

// AllowsFullStudentPII, devredilmiş istek öğrencinin tam kişisel verisini görebilir mi?
// Personel (staff) rolü hiçbir koşulda tam öğrenci kişisel verisi almaz; öğretmen yalnızca
// öğrenci verisi gerektiren bir sayfanın yetkisine sahipse alır.
func AllowsFullStudentPII(info Info) bool {
	if info.OriginalRole == "staff" {
		return false
	}
	return NeedsStudentPII(info.Pages)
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
	if method == http.MethodGet || method == http.MethodHead {
		for _, needed := range lookupPaths[path] {
			for _, page := range pages {
				if page == needed {
					return true
				}
			}
		}
	}
	return false
}

// CouldGrant, bu yol herhangi bir yetkiyle açılabiliyor mu? Açılamıyorsa yetki sorgusu hiç yapılmaz.
func CouldGrant(method, path string) bool {
	return Grants(Pages, method, path)
}

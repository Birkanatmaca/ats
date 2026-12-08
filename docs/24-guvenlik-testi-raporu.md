# 24 · Güvenlik testi raporu (8 Aralık 2026)

Yerel test ortamında (Go API + Postgres, demo okul) yapılan güvenlik incelemesi. Kapsam:

- Bağımlılık CVE taraması: `govulncheck`, `npm audit`.
- Statik analiz: `gosec` ve elle kod incelemesi (SQL, yetki/IDOR, kimlik doğrulama, dosyalar).
- Çalışan API'ye canlı saldırı testleri: `scripts/qa/security.py`.

## Özet

| Alan | Sonuç |
| --- | --- |
| SQL injection | **Açık yok.** Tüm kullanıcı girdisi `$n` parametresiyle bağlanıyor; ORDER BY/kolon adı gibi dinamik SQL parçaları sabit. Canlı denemeler (UNION, `pg_sleep`, `' OR 1=1`) sonuçsuz. |
| Go bağımlılıkları | pgx'te SQL injection CVE'si (GO-2026-5004) dahil 15 açık → **0** |
| Web bağımlılıkları | 14 açık (react-router open redirect, dompurify XSS, vite…) → **0** |
| Yetki / IDOR | 2 yüksek, 3 orta, 1 düşük bulgu → **hepsi düzeltildi** |
| Canlı testler | `security.py` 68/68, `regression.py` 31/31 |

## Düzeltilen bulgular

### Yüksek

1. **Müdür, okuldaki diğer yöneticilerin hesabını ele geçirebiliyordu.**
   - Yol: `PATCH /principal/users/{id}` ile sistem yöneticisinin ya da başka bir müdürün e-postası kendi adresine çevriliyor, ardından "şifremi unuttum" ile hesap alınıyordu.
   - Aynı uç noktadan herhangi bir öğretmen müdüre yükseltilebiliyordu.
   - Düzeltme: okul yöneticisi artık kendi seviyesindeki ya da üstündeki hesabı düzenleyemiyor, kimseyi kendi seviyesine yükseltemiyor ve bu uç noktadan kendi hesabını değiştiremiyor.
2. **Rolü düşürülen ya da pasife alınan kullanıcının oturumu kapanmıyordu.**
   - Rol, 8 saat geçerli olan token'ın içindeydi; kullanıcı bu süre boyunca eski yetkisiyle işlem yapabiliyordu.
   - Düzeltme: rol, giriş e-postası ya da aktiflik değişince tüm oturumlar anında geçersiz oluyor.

### Orta

3. **Rolü olmayan kullanıcı müdür sayılıyordu.**
   - Sorgulardaki `COALESCE(r.code, 'principal')` varsayılanı, rol kaydı eksik bir hesabı müdür yapıyordu.
   - Düzeltme: rolü olmayan hesap giriş yapamıyor.
4. **Kapsamlı rehber öğretmen, atanmadığı öğrencilerin notlarını görebiliyordu.**
   - Etkilenen yerler: öğrenci akademik özeti, ölçme sonuçları, sınıf özeti ve gelişim raporu PDF'i.
   - Düzeltme: rehber öğretmen artık yalnızca kendi öğrencilerinin notlarını görüyor.
5. **Müdür, gizli rehberlik vaka eklerini indirebiliyordu.**
   - Vaka özetini maskeli gören müdür, `/files` üzerinden eklere doğrudan erişebiliyordu.
   - Düzeltme: ekler yalnızca vakaya erişimi olan rehber öğretmene açık.

### Düşük

6. **Veli ekranından yönetici hesabı pasife alınabiliyordu.**
   - İçe aktarma, aynı e-postalı bir yönetici hesabına veli rolü ekleyebiliyordu. Bu hesap sonra "veliler" yetkisi verilmiş bir öğretmen tarafından pasife alınabiliyordu.
   - Düzeltme: yönetici hesapları veli olarak bağlanmıyor ve veli ekranından değiştirilemiyor.
7. **Denetim kaydı aramasında `%` ve `_` joker karakter olarak çalışıyordu.**
   - Düzeltme: bu karakterler kaçırılıyor ve arama metni 100 karakterle sınırlı.
8. **CORS'ta artık kullanılmayan başlıklara izin veriliyordu.**
   - `X-Role`, `X-User-Id` gibi başlıklar kimlik için kullanılmıyordu; izin listesinden kaldırıldı.

## Bağımlılık güncellemeleri

- **Go modülleri:**
  - pgx v5.7.2 → v5.13.0
  - x/text v0.21 → v0.44
  - x/net v0.21 → v0.63
  - x/crypto v0.31 → v0.60
- **Go sürümü:** `go.mod` içindeki `toolchain go1.27.4` ile standart kütüphanedeki net/http, HTTP/2, TLS ve x509 açıkları kapandı.
- **Docker:**
  - Derleme imajı `golang:1.23` → `golang:1.27`. 1.23 artık güvenlik güncellemesi almıyor.
  - Çalışma imajı `alpine:3.21` → `alpine:3.23`, `apk upgrade` eklendi.
  - `go.sum` imaja kopyalanıyor; böylece bağımlılık bütünlüğü doğrulanıyor.
- **CI:** Go sürümü `go.mod` dosyasından okunuyor.
- **Web:** `react-router-dom` 6 → 7 ve `npm audit fix` uygulandı. Derleme başarılı.

## Doğrulanan, sorun bulunmayan alanlar

- **JWT:**
  - `alg=none`, imzası bozuk token ve varsayılan geliştirme anahtarıyla imzalanmış token reddediliyor.
  - Üretim ortamı zayıf anahtarla başlamıyor.
  - Çıkıştan sonra token geçersiz oluyor.
- **Brute-force:** girişte hız sınırı var (429 dönüyor).
- **Kullanıcı tespiti:** hata mesajları ve "şifremi unuttum" cevabı, kayıtlı olan ve olmayan e-posta için aynı.
- **IDOR:**
  - Veli başka bir öğrencinin yoklama, program, ödeme, not ve rehberlik bilgisine erişemiyor.
  - Öğretmen, veli, öğrenci ve şoför yönetim uç noktalarına erişemiyor.
- **Dosyalar:**
  - Yol atlatma (`../`, URL kodlamalı, Windows yolu) engelleniyor.
  - HTML/script yüklemesi reddediliyor.
- **Başlıklar ve sınırlar:**
  - `nosniff`, `X-Frame-Options`, CSP başlıkları var.
  - Yabancı origin CORS'ta yansıtılmıyor.
  - Büyük istek gövdesi reddediliyor.
- **Okullar arası erişim:** hiçbir uç noktada başka okulun verisine erişilemiyor (sorgular `tenant_id` ile sınırlı).

## Açık kalanlar / öneriler

- **Mobil (Expo) bağımlılıkları:** `npm audit` 46 kayıt gösteriyor.
  - Neredeyse tamamı geliştirme/derleme araçlarında (vitest, metro, babel, eas-cli zinciri) ve uygulamaya girmiyor.
  - Uygulamaya giren tek kayıt, expo-router'ın kullandığı `query-string` / `decode-uri-component`. Bu, bozuk deep link ile yalnızca uygulamanın kendisini yavaşlatabilecek (DoS) düşük riskli bir açık.
  - npm'in önerdiği "düzeltme" Expo'yu eski sürüme indiriyor; uygulanmadı. Bir sonraki Expo SDK yükseltmesinde birlikte çözülmeli.
- **Yerel geliştirme:** Go'yu 1.27.4+ sürümüne güncelleyin (`go.mod` toolchain satırı bunu otomatik indiriyor).
- **Canlı ortam:** `JWT_SECRET` en az 32 karakter ve rastgele olmalı. HTTPS ve HSTS ters vekil (proxy) katmanında açık olmalı.
- **Kalıcı test:** `scripts/qa/security.py` her sürüm öncesinde `regression.py` ile birlikte çalıştırılmalı.

# Akıllı Okul Yönetim Platformu

Bu depo, özel okul, kolej, kreş, kurs ve etüt merkezleri için geliştirilecek web ve mobil tabanlı okul yönetim platformunun ürün, mimari ve geliştirme dokümantasyonunu içerir.

Teknik ana kararlar:

- Backend: Go
- Web frontend: React
- Mobil frontend: React ekosistemi içinde ayrı mobil uygulama; önerilen yön React Native/Expo
- Veritabanı: PostgreSQL
- Mimari yaklaşım: modüler SaaS, kurum bazlı veri izolasyonu, rol ve kapsam bazlı yetkilendirme

Başlangıç noktası için [dokümantasyon indeksi](docs/README.md) dosyasını takip edin.

## Geliştirme

Backend API:

```bash
make backend-dev
```

Web panel:

```bash
cd frontend/apps/web
npm install
make -C ../../.. web-dev
```

PostgreSQL:

```bash
make postgres-up
```

Kalıcı veritabanı şeması [backend/migrations/000001_initial_schema.sql](backend/migrations/000001_initial_schema.sql) ve devam migration dosyaları içinde tutulur. API varsayılan olarak PostgreSQL bağlantısı bekler. Lokal demo için kalıcı olmayan in-memory repository kullanılacaksa `ALLOW_IN_MEMORY_FALLBACK=true` açıkça verilmelidir.

## Geliştirme Süper Admin

İlk migration içinde geliştirme amaçlı süper admin hesabı seed edilir:

- E-posta: `superadmin@ots.local`
- Şifre: `OtsAdmin!2026`

Atlas demo seed'i ayrıca şoför mobil akışı için `sofor@atlas.k12.tr` / `OtsSofor!2026` hesabını ve örnek 5/A servis rotasını ekler.

Bu hesap yalnızca geliştirme başlangıcı içindir; gerçek deployment öncesinde şifre ve parola hash stratejisi production standardına taşınmalıdır.

## Test Sunucusuna Deploy (153.56.210.50)

Tek komut:

```bash
./deploy.sh
```

Bu komut backend testlerini çalıştırır, çalışma klasörünü (commit edilmemiş değişiklikler dahil) sunucuya gönderir, imajları sunucuda derler, veritabanı geçişlerinden önce yedek alır, servisleri ayağa kaldırır ve sağlık kontrolü yapar. Bittiğinde adresleri yazar:

- Tanıtım sitesi: `https://ogtasis.com`
- Web paneli: `https://panel.ogtasis.com` (platform yönetimi girişi: `/securityadmin`)
- Mobil web: `https://mobile.ogtasis.com`
- API: `https://panel.ogtasis.com/api/v1`

Alan adları sunucudaki ortak Caddy üzerinden HTTPS ile yayınlanır; `./deploy.sh domains` Caddy'deki OGTA bloğunu yeniden yazar. IP üzerinden doğrudan erişim için `:8095` (panel) ve `:8096` (mobil web) portları da açıktır.

Sık kullanılan komutlar:

| Komut | Ne yapar |
| --- | --- |
| `./deploy.sh check` | Sunucuyu salt-okunur kontrol eder (docker, portlar, disk) |
| `./deploy.sh status` | Yayındaki sürüm ve servis durumu |
| `./deploy.sh logs backend -f` | Canlı log |
| `./deploy.sh rollback` | Bir önceki sürüme döner (DB geçişleri geri alınmaz) |
| `./deploy.sh backup` / `restore` | Veritabanı yedeği al / yedekten dön |
| `./deploy.sh env` | Sunucudaki `.env` dosyasını düzenle, ardından `./deploy.sh restart` |

Notlar:

- Sunucu başka projelerle paylaşıldığı için yığın 80/443'e dokunmaz; yalnızca 8095 ve 8096 portlarını açar. Portlar `/opt/ogta/shared/.env` içinden değiştirilebilir.
- Sunucu düzeni: `/opt/ogta/releases/<sürüm>` (son 3 sürüm), `/opt/ogta/current` (yayındaki), `/opt/ogta/shared/.env` (gizli değerler, ilk deploy'da rastgele üretilir), `/opt/ogta/backups` (son 10 yedek).
- SSH anahtarınızın sunucuda `root` için tanımlı olması gerekir. Farklı hedef için `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_PATH` ortam değişkenleri veya depo kökünde `.deploy.env` dosyası kullanılır.
- Geçişler geliştirme hesaplarını (ör. `superadmin@ots.local`) bilinen şifrelerle oluşturur. Sunucu internete açık olduğu için ilk deploy'dan sonra bu şifreleri değiştirin.
- Gerçek telefondaki mobil uygulamayı bu sunucuya bağlamak için: `EXPO_PUBLIC_API_URL=http://153.56.210.50:8095`.
- Canlı ortam (`188.132.234.29`) için eski akış geçerlidir: `make prod-deploy`.

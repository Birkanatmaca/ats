# Rol Bazlı Uçtan Uca Test Raporu

Tarih: 7 Aralık 2026 · Ortam: yerel test (staging ayarları, tüm modüller açık) · Demo okul: Özel Atlas Koleji

## Özet

Uygulama yedi rolde (müdür, öğretmen, rehberlik, veli, öğrenci, şoför, personel) ve süper admin için gerçek bir okul günü senaryosuyla test edildi. Testler web panelini, API'yi ve Android emülatörüne kurulu native mobil uygulamayı kapsıyor. Yaklaşık 60 hata bulundu ve düzeltildi. Bunların 9'u kritikti: veri kaybı, gizli veri sızıntısı ya da temel bir işin hiç yapılamaması.

Düzeltmelerden sonra veritabanı sıfırdan kuruldu ve demo verisi yeniden yüklendi. Ardından 31 adımlık regresyon kontrolü (`scripts/qa/regression.py`) çalıştırıldı: **31/31 geçti.** Backend'in tüm Go testleri, web paneli ve mobil uygulama tip kontrolleri de temiz.

## Nasıl test edildi

| Alan | Yöntem |
| --- | --- |
| Müdür | Web paneli ekran ekran + API: öğrenci/öğretmen/sınıf işlemleri, ders programı, duyuru, tahsilat, personel, yetkiler, raporlar |
| Öğretmen, rehberlik | Web + mobilin çağırdığı API'ler: yoklama, ödev, not, gözlem, vaka/not/plan, yapay zekâ asistanı |
| Veli, öğrenci | Mobil uygulama ekranları + her ekranın API'si; başka öğrencinin verisine ID değiştirerek erişim (IDOR) denemeleri |
| Şoför, personel, süper admin | Sefer başlat/konum gönder/bitir, görevler, platform yönetimi |
| Güvenlik | Kurumlar arası izolasyon, token kurcalama, oturum iptali, giriş deneme sınırı, dosya yükleme, hata mesajlarında iç bilgi sızıntısı |

Roller arası akışlar da uçtan uca denendi. Örneğin öğretmenin verdiği ödev öğrenciye düşüyor, öğrenci teslim ediyor, öğretmen puanlıyor ve veli sonucu görüyor.

## Mobil uygulama testi (Android emülatör)

Uygulama native olarak derlendi ve Android 16 emülatörüne kuruldu (`npx expo run:android`, Türkiye saat dilimi). Yedi rolün mobil ekranlarının hepsi açılıp ekran görüntüsüyle kontrol edildi.

Gerçek kullanımla uçtan uca denenen akışlar:

| Akış | Sonuç |
| --- | --- |
| Öğrenci ödevi mobilden teslim eder | Sayaçlar anında güncellendi |
| Türkçe öğretmeni mobilden 85 puan verir | Veli puanı ve "Ödev değerlendirildi" bildirimini aldı |
| Şoför seferi başlatır, GPS konumu gönderir | Canlı harita ve araç izi çalıştı |
| Şoför "Bindi" işaretler | Veliye "Öğrenciniz servise bindi" bildirimi gitti |
| Şoför seferi bitirir | Sefer kapandı |
| Personel görevini tamamlar | Sayaçlar ve müdür tarafı güncellendi |
| Diğer adımlar | Bildirim izni, klavye ile giriş, çıkış ve yetkisiz sayfa uyarısı sorunsuz |

Mobilde bulunan ve düzeltilen sorunlar:

- **Öğretmen ödev listesi:** Başka öğretmenin ödevi listede görünüyor, açılınca "Ödev bulunamadı" hatası veriyordu. Liste artık yalnızca öğretmenin kendi verdiği ödevleri gösteriyor.
- **Öğretmen ana ekranı:** Gün bittiği halde "Sıradaki ders: 09:00" gösteriliyordu. Artık "Bugünkü dersleriniz tamamlandı" yazıyor.
- **Veli tahsilat sekmesi:**
  - "5 bekleyen taksit" deyip 3 taksit listeliyordu; artık tüm taksitler listeleniyor.
  - Tarihler "2026-11-23" yerine "23 Kas 2026" biçiminde. Müdür ekranlarındaki tahsilat ve yemek menüsü tarihleri de aynı şekilde düzeltildi.
- **Müdür ana ekranı:** "6 öğretmen" yazarken listede 4 öğretmen vardı. Sayıma artık rehber öğretmen ve pasif hesaplar girmiyor.
- **Şoför ekranı:** Konum servisi kapalıyken İngilizce teknik hata ("Location request failed…") gösteriliyordu. Artık Türkçe ve ne yapılacağını söyleyen bir mesaj çıkıyor.
- **Küçük metin düzeltmeleri:**
  - Rehberlikte İngilizce "untracked" etiketi "Gözlemsiz" oldu.
  - Duyurularda "Karma hedef" yerine "Sınıf velileri" gibi açık etiketler var.
  - Ders programı geçmişinde "5. gün" yerine gün adı yazıyor.
  - Yakınlık bilgisi büyük harfle başlıyor ("Anne").
  - Giriş ekranında şifre alanı boşken dolu görünüyordu; yer tutucu "Şifrenizi girin" oldu.
  - Klavyede Enter ile sonraki alana geçiş ve giriş eklendi.

iOS bu makinede test edilemedi (Windows). Arayüz kodu ortak olduğu için Android sonuçları büyük ölçüde geçerli. Yine de yayından önce bir iPhone'da kısa bir deneme yapılmalı.

## Çoklu cihaz, tablet ve tasarım uyumu testi

Uygulama **release (yayın) derlemesi** olarak, yani müşterinin yükleyeceği APK'ya yakın biçimde, üç farklı ekranda test edildi. Bu derlemede geliştirme araçları yok ve kod küçültülmüş.

| Cihaz | Ekran |
| --- | --- |
| Telefon | 1080×2400, 420 dpi |
| Küçük telefon | 360×640 dp |
| Pixel Tablet | 1280×800 dp, yatay ve dikey |

Yedi rolün ekranları her cihazda açılıp karşılaştırıldı.

Tasarım ölçütü veli ve öğretmen ekranlarının ortak düzenidir:
- **Ana sayfalar** `HomeSheet` (turuncu karşılama) düzenini kullanır.
- **İç sayfalar** `PageSheet` düzenini kullanır: mavi başlık, `SheetStats` özet şeridi, yuvarlak köşeli panel.
- **Tablet:** Yan menü açılır, kartlar 2–3 sütuna geçer.

Bu ölçütün dışında kalan ekranlar aynı düzene taşındı:
- **Rehberlik (tüm ekranlar):** Her sayfada farklı renkte yüzen başlık kartları, gri zemin ve tablette tek sütun vardı. Ana sayfa artık öğretmenle aynı karşılama düzeninde; Öğrenciler, Notlar, Gözlemler, Takip planları, Risk takibi, öğrenci ve vaka detayları ortak düzende. Tablette kartlar iki sütuna geçiyor.
- **Şoför ekranı:** Başlıkta rota, plaka ve şoför; altında durak, öğrenci ve paylaşım durumu. Harita ve durak listesi beyaz kartlarda. Başlat/durdur butonu her zaman erişilebilir şekilde altta sabit, paylaşım açıkken kırmızı.

Bulunan ve düzeltilen diğer sorunlar:
- **Yatay tablet girişi:** Klavye açılınca "Giriş yap" butonu klavyenin altında kalıyordu; artık odaklı alanla birlikte görünür kalıyor.
- **Tablet yan menüsü:** Menü sığmadığında alt maddeler kesik görünüyordu; artık kaydırma çubuğu görünüyor.
- **Veli ana ekranı:** Geç kalmayı da "devamsızlık" olarak sayıyordu; artık yalnızca gelmeyen sayılıyor.
- **Çift devamsızlık bildirimi:** Öğretmen yoklamayı kapatınca veliye aynı bildirim iki kez gidiyordu; birinin metninde ham oturum kimliği de görünüyordu. Bildirim artık tek yerden üretiliyor. Müdürün girdiği yoklama da artık telefona bildirim gönderiyor (önceden göndermiyordu).
- **İnternet kesintisi:** Hiçbir rolde çevrimdışı olunduğu belli olmuyordu. Artık alt menünün üstünde "İnternet yok · son yüklenen bilgiler" uyarısı çıkıyor. Bağlantı geri gelince veya uygulama yeniden ön plana alınınca veriler kendiliğinden tazeleniyor (React Query bağlantı ve uygulama durumuna bağlandı).
- **Klavyeyle giriş:** Klavyedeki "Git" ile girişte, telefon yavaşsa son yazılan karakterler gönderilmeyebiliyordu; artık alanın kendi metni gönderiliyor.

Gerçek kullanım senaryoları (hepsi sorunsuz):

| Senaryo | Sonuç |
| --- | --- |
| Canlı yoklama: öğretmen ders saatinde tabletten yoklama alır | Veli anında devamsızlık bildirimi aldı; öğrencinin telefonunda kayıt göründü |
| Uygulama zorla kapatılıp açılır | Oturum korundu |
| Android geri tuşu | Detay paneli → ana sekme → uygulamadan çıkış sırası doğru |
| Oturum başka cihazdan kapatılır ("tüm cihazlardan çıkış") | Uygulama çökmeden giriş ekranına döndü |
| Uçak modu | Veriler önbellekten gösterildi, uyarı çıktı; bağlantı gelince uyarı kayboldu |
| Koyu tema ve 1,3× yazı boyutu | Taşma veya okunmayan alan yok |
| 360 dp küçük ekran | Tüm rollerin ana ekranları sığıyor |

Test sırasında arada bir görülen "E-posta veya şifre hatalı" sorunu incelendi. Sunucu, emülatöre otomatik tuş gönderildiğinde ilk karakterin yük altında kaybolduğunu gösterdi. Gerçek kullanıcıyı etkileyen bir uygulama hatası değildir.

Öneriler (yapılmadı):
- Oturum başka cihazdan kapatıldığında girişte "Oturumunuz sonlandırıldı" gibi bir açıklama gösterilmeli.
- Rehberlik ana sayfasında profil fotoğrafı yerine baş harfler görünüyor; ortak `HomeSheet` bileşenine fotoğraf desteği eklenebilir.

## Kritik hatalar (düzeltildi)

1. **Öğrenci düzenleme ve sınıf değiştirme 500 veriyordu.** Web panelinden herhangi bir öğrenciyi kaydetmek başarısızdı (SQL parametre hatası).
2. **Veli, rehberin gizli notunu içeren gelişim raporunu indirebiliyordu.** Öğrenci raporlarına artık yalnızca müdür, yetkili rehberlik ve raporu üreten erişebiliyor.
3. **Yoklama ikinci haftada çalışmıyordu.** Oturum yalnızca derse bağlıydı, tarihe değil. Gelecek pazartesi öğretmen aynı dersin yoklamasını açınca geçen haftanın kapanmış kaydını görüyordu. Oturum artık ders + gün için tutuluyor (migration 000046).
4. **Ders programı oluşturucu çakışan dersler üretiyordu.** Doğrulama da bunları geçerli sayıp yayına izin veriyordu. Artık saatler çakışmıyor, dersler beş güne dağılıyor ve gerçek zaman çakışmaları yayını engelliyor.
5. **Yapay zekâ asistanında onaylanan her işlem 500 veriyordu.** Gözlem, rehberlik notu, duyuru ve destek talebi bu yoldan kaydedilemiyordu. Sebep: onay özeti ham JSON üzerinden hesaplanıyordu, veritabanı ise JSON'u yeniden biçimlendiriyordu.
6. **Personel tüm öğrenci listesini görebiliyordu** (veli telefonu ve doğum tarihiyle). Artık personel yalnızca ad, sınıf ve numara görüyor.
7. **"Veliler + 5/A" duyurusu okuldaki tüm velilere gidiyordu.** Ayrıca sınıf duyuruları öğrencilere hiç ulaşmıyordu. Hedefleme kuralı tek yerde toplandı ve web panelinde "Alıcılar: 5/A velileri · tahmini N kişi" önizlemesi gösteriliyor.
8. **Rol belirtmeden kullanıcı güncellemek kullanıcıyı müdür yapıyordu.**
9. **Süper admin temiz kurulumda giriş yapamıyordu.** İlk şifre ataması migration'lardan önce çalışıyordu.

## Önemli düzeltmeler

- **Saat dilimi:** Ders saatleri ve yoklama pencereleri sunucunun yerel saatiyle hesaplanıyordu. UTC çalışan Docker sunucusunda 3 saat kayma olurdu. Uygulama artık Europe/Istanbul'u varsayıyor (`main.go`, `Dockerfile`).
- **Gizlilik:**
  - Müdür, rehberlik not listesinde gizli notları açık metin görüyordu; artık maskeli.
  - Veliye iç vaka başlığı gidiyordu; kaldırıldı.
- **Güvenlik:**
  - Giriş deneme sınırı sahte `X-Forwarded-For` başlığıyla aşılabiliyordu.
  - Profil fotoğrafına `javascript:` ya da dış adres yazılabiliyordu.
  - Geçici şifre "yeni şifre" olarak kabul ediliyordu.
- **PDF raporlar:** Türkçe karakterler bozuktu ("Ozel", "Ogrenci"). Yedi rapor türünün hepsi düzeltildi. Etiket çakışmaları ve ham kodlar ("not_enough_data", "follow_up") da giderildi. Makbuzda kullanıcı kimliği yerine ad soyad yazıyor.
- **Öğretmen paneli:**
  - "Bugünkü dersler" tüm haftayı gösteriyordu.
  - Duyuru hedefleri "teachers/all" diye İngilizce görünüyordu.
- **Müdür paneli:**
  - Öğretmen formu yalnızca branşı kaydediyordu; ad, haftalık saat ve sınıf sessizce kayboluyordu.
  - Haftalık saat hep 0 olduğundan her öğretmen "kapasite aşımı" görünüyordu.
  - Yayındaki ders programı "Program yok" diye etiketleniyordu.
  - Öğleden sonraki dersler program tablosunda kayboluyordu.
  - Sınıf silme ve şube işlemleri kaydedilmiyordu.
  - Yeni eklenen öğretmenler listede görünmüyordu.
- **Servis:**
  - İki rotalı şoför yalnızca ilk rotayı başlatabiliyordu.
  - İleri tarihli bir GPS noktası canlı haritayı donduruyordu.
  - Şoför uygulamasında öğrenci "Bindi / İndi / Gelmedi" işaretleme yoktu; eklendi.
- **Doğrulama:** Bunlar artık 500 ya da sessiz kabul yerine açık Türkçe mesaj veriyor:
  - gelecek doğum tarihi
  - 2020 teslim tarihli ödev
  - geçersiz gözlem kategorisi
  - aynı okul numarası veya sınıf adı
  - bilinmeyen sefer
  - plaka tekrarı
  - geçersiz saat
- **Arama:** "Ayse" artık "Ayşe"yi buluyor. `%` ve `_` artık tüm öğrencileri getirmiyor.
- **Yapay zekâ asistanı:**
  - Gözlem notunu bozuyordu ("dikkat i ekle").
  - "Bugünkü derslerimi özetle" ve "aktif dersim" önerileri çalışmıyordu.
- **Demo verisi:**
  - Çift "Ayşe Kara" ve "Cem Arslan" kayıtları gizlendi.
  - Bir kişilik servis aracının kapasitesi 16'ya çıkarıldı.
  - Rehberlik ekranları için örnek vaka, not, plan ve risk takibi eklendi.
  - Öğretmenlere haftalık 24 saat kapasite verildi.
  - Ders programının "AI Taslak Program" adı değiştirildi.

## Açık konular ve karar bekleyenler

- **"Şifremi unuttum" e-posta göndermiyor.** Backend'de e-posta gönderici yok. Ekran "e-posta kutunuzu kontrol edin" diyor ama hiçbir şey gelmiyor. Demoda gösterilmemeli; gerçek kullanım için bir e-posta servisi (SMTP/SES) bağlanmalı.
- **Yoklama yalnızca ders saatinde açılıyor** (başlangıçtan 10 dk önce, bitişten 10 dk sonraya kadar). Demo saati ders saatlerine denk gelmezse öğretmen yoklaması canlı gösterilemez. Müdür ekranından gün bazlı yoklama her zaman girilebilir.
- **Okul saatleri ayarı yok.** Ders programı oluşturucu sabit varsayılanlarla çalışıyor: 08:00, 40 dk ders, 10 dk teneffüs, 7 ders. Okul bazında ayar ekranı ileride gerekli.
- **Eski tek alanlı (`audience`) duyuru isteği** `publish:false` olsa bile hemen yayınlanıyor. Web ve mobil yeni alanı kullandığı için etkilenmiyor; eski istemci yoksa bu davranış kaldırılmalı.
- **"Öğrenciler" sayfası yetkisi verilen personel** tam öğrenci verisini görmeye devam ediyor. Müdürün bilinçli verdiği bir yetki; istenirse tamamen kapatılabilir.
- **Şoför işaretlemeleri** sunucuya kaydediliyor ama uygulama yeniden açılınca ekranda "işaretsiz" görünüyor (şoförün olay listesini okuma yetkisi yok).
- **Şoför konumu:** Emülatörde "konum doğruluğu" sistem penceresi reddedildiğinde ilk konum güncellemeleri birkaç saniye gecikebiliyor. Gerçek telefonda konum servisi açıkken sorun beklenmiyor; demo öncesi şoför telefonunda konumun açık olduğundan emin olun.
- **Test verisi:** Duyuru listesinde regresyon testinden kalan "RG 5/A sınıfı" gibi kayıtlar var. Demodan önce veritabanını sıfırlayıp seed'i yeniden yükleyin.
- **Tekrar üretilemedi:** İlk regresyon koşusunda bir öğrencinin sınıf geri alımı kayda geçmemiş göründü. Aynı adımlar üç ayrı öğrenciyle tekrarlandı ve sorun bir daha üretilemedi.
- **Mobil alt menü:** Çentikli tasarım gereği sayfa içeriği ortadaki logonun arkasından görünüyor. Kozmetik; gerçek telefonda da aynı.

## Demo için öneriler

- **Hazırlık:** Demodan önce veritabanını sıfırlayıp `deploy/staging/demo-accounts.sql` ve `deploy/staging/demo-seed.py` dosyalarını yükleyin. Seed kendi tarihini "bugün" alır, böylece ödev, yoklama ve menü güncel görünür.
- **Hesaplar** (şifre `Par0la.123`): `mudur@`, `ogretmen@`, `rehberlik@`, `veli@`, `ogrenci@`, `sofor@`, `personel@demo.com`.
- **Önerilen akış:**
  1. Müdür panosu.
  2. Öğretmen ödev verir.
  3. Öğrenci mobilde teslim eder.
  4. Öğretmen puanlar.
  5. Veli mobilde sonucu ve duyuruyu görür.
  6. Şoför seferi başlatır, veli canlı konumu görür.
  7. Rehberlik vakası; müdür gizli içeriği maskeli görür.
- **Doğrulama:** Ortamın sağlıklı olduğunu demo öncesi `python -X utf8 scripts/qa/regression.py` ile doğrulayın. Betik kayıt oluşturur; yalnızca test ortamında çalıştırın.

## Değişiklik özeti

- 83 dosya değişti.
- 3 yeni migration:
  - `000044` öğretmen haftalık saati
  - `000045` öğrenci cinsiyet ve ad/soyad
  - `000046` yoklama oturumu tarihi
- Yeni birim testleri: zamanlama çakışması, duyuru hedefleme, istemci IP, rol kapsamı, PDF Türkçe kodlama, servis, yapay zekâ niyetleri.
- Canlı ya da test sunucusuna dağıtım yapılmadı.

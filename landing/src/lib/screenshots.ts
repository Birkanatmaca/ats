/**
 * Çözüm sayfalarında kullanılan ekran görüntüleri. Hepsi OGTA web panelinin kendisinden,
 * tanıtım (demo) okulunun örnek verisiyle alınmıştır; görsellerdeki kişi adları gerçek değildir.
 */
export type Screenshot = {
  src: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
};

function shot(name: string, alt: string, caption: string, height = 1000): Screenshot {
  return { src: `/ekran/${name}.webp`, alt, caption, width: 1600, height };
}

export const SCREENSHOTS = {
  "principal-overview": shot(
    "principal-overview",
    "OGTA müdür paneli genel bakış ekranı: aktif öğrenci, yoklama tamamlama ve günün katılım oranı",
    "Müdür paneli: günün yoklama durumu, katılım oranı ve bekleyen işler açılış ekranında."
  ),
  "principal-classes": shot(
    "principal-classes",
    "OGTA sınıf ve şube yönetimi ekranı",
    "Sınıflar ve şubeler: her sınıfın mevcudu tek ekranda, ayrıntıya tek tıkla inilir.",
    460
  ),
  "principal-reports": shot(
    "principal-reports",
    "OGTA yönetici rapor özeti: yoklama tamamlanma, tahsilat, rehberlik ve servis göstergeleri",
    "Rapor özeti: yoklama, tahsilat, rehberlik ve servis seçilen tarih aralığında yan yana."
  ),
  "principal-attendance": shot(
    "principal-attendance",
    "OGTA yoklama takip ekranı: sınıf bazında gelen ve gelmeyen öğrenci sayıları",
    "İdare görünümü: hangi sınıfın yoklaması alındı, kaç öğrenci geldi, kaçı gelmedi.",
    880
  ),
  "guardian-attendance": shot(
    "guardian-attendance",
    "OGTA veli ekranında öğrencinin ders bazlı devamsızlık kayıtları",
    "Veli görünümü: çocuğun ders ders yoklama kayıtları ve katılım oranı.",
    720
  ),
  "guardian-overview": shot(
    "guardian-overview",
    "OGTA veli paneli: öğrenci özeti, haftalık ders programı, devamsızlık ve duyurular",
    "Veli paneli: çocuğun haftalık programı, devam durumu ve okul duyuruları bir arada."
  ),
  "teacher-homework": shot(
    "teacher-homework",
    "OGTA öğretmen ödev ekranı: verilen ödevler ve teslim durumu",
    "Öğretmen ödev ekranı: hangi ödevin kaç öğrenci tarafından teslim edildiği tek bakışta.",
    620
  ),
  "principal-schedule": shot(
    "principal-schedule",
    "OGTA ders programı ekranı: haftalık program, çakışma doğrulaması ve öğretmen ders yükü",
    "Ders programı: yayındaki program, çakışma denetimi, öğretmen yükü ve değişiklik geçmişi."
  ),
  "guidance-overview": shot(
    "guidance-overview",
    "OGTA rehberlik paneli: öğretmen gözlemleri, risk sinyalleri ve takip planları",
    "Rehberlik paneli: öğretmen gözlemleri, dikkat gerektiren öğrenciler ve açık takip planları."
  ),
  "principal-billing": shot(
    "principal-billing",
    "OGTA tahsilat ekranı: tahsil edilen, bekleyen ve geciken taksitler",
    "Tahsilat: tahsil edilen ve bekleyen tutarlar, geciken taksitler ve taksit listesi."
  ),
  "principal-life": shot(
    "principal-life",
    "OGTA okul yaşamı ekranı: haftalık yemek menüsü, etüt oturumları ve kulüpler",
    "Okul yaşamı: haftalık yemek menüsü, etüt oturumları ve kulüp üyelikleri."
  )
} satisfies Record<string, Screenshot>;

export type ScreenshotKey = keyof typeof SCREENSHOTS;

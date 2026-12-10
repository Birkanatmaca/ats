import { KEYWORD_CLUSTERS, SEO_CATEGORIES, keywordsToMeta, type SeoCategory } from "./seo-keywords";
import { SCREENSHOTS, type Screenshot, type ScreenshotKey } from "./screenshots";

export type ComparisonRow = {
  label: string;
  ogta: string;
  legacy: string;
};

export type UseCase = {
  title: string;
  description: string;
};

export type SolutionPageConfig = {
  path: string;
  slug: string;
  category: SeoCategory;
  title: string;
  metaDescription: string;
  keywords: string;
  h1: string;
  /** Kartlarda ve bağlantılarda kullanılan kısa ad. */
  shortLabel: string;
  /** Çözümler sayfasındaki kart özeti. */
  summary: string;
  lead: string;
  sections: { title: string; paragraphs: string[] }[];
  /** "Nasıl çalışır" adımları. */
  steps?: { title: string; text: string }[];
  /** Hangi rol ne görür. */
  roles?: { role: string; text: string }[];
  screenshots: Screenshot[];
  features: { title: string; text: string }[];
  faq: { question: string; answer: string }[];
  relatedLinks: { href: string; label: string }[];
  sitemapPriority: number;
  highlights?: string[];
  useCases?: UseCase[];
  comparisonRows?: ComparisonRow[];
};

type PageDraft = Omit<SolutionPageConfig, "keywords" | "relatedLinks" | "screenshots"> & {
  screenshotKeys?: ScreenshotKey[];
  related: string[];
};

/**
 * Her sayfa tek bir arama niyetine cevap verir. Aynı niyeti farklı kelimelerle tekrarlayan eski
 * sayfalar (okul-yazilimi, okul-yonetim, okul-otomasyon-sistemi, okul-takip, devamsizlik-takip-sistemi,
 * kolej-yonetim-sistemi, egitim-kurumu-yazilimi) buradaki sayfalara birleştirildi; eski adresler
 * nginx.conf içinde kalıcı (301) yönlendirilir.
 */
const solutionPageDrafts: PageDraft[] = [
  {
    slug: "okul-yonetim-sistemi",
    path: "/okul-yonetim-sistemi",
    category: "yonetim",
    sitemapPriority: 0.97,
    title: "Okul Yönetim Sistemi ve Okul Yazılımı | OGTA",
    metaDescription:
      "OGTA okul yönetim sistemi: yoklama, ders programı, ödev, not, veli bildirimi, tahsilat ve servis takibi tek okul yazılımında. Müdür, öğretmen, veli ve öğrenci aynı veriyle çalışır.",
    h1: "Okul Yönetim Sistemi",
    shortLabel: "Okul yönetim sistemi",
    summary:
      "Yoklamadan tahsilata, ders programından servis takibine okulun bütün günlük işleri tek okul yazılımında.",
    lead:
      "OGTA, bir okulun gün içinde yaptığı işleri tek bir okul yazılımında toplar: yoklama, ders programı, ödev, not, duyuru, tahsilat ve servis. Müdür, öğretmen, rehber öğretmen, veli, öğrenci ve servis şoförü aynı sisteme kendi ekranından girer; herkes yalnızca kendi yetkisindeki bilgiyi görür.",
    screenshotKeys: ["principal-overview", "principal-classes"],
    sections: [
      {
        title: "Okul yönetim sistemi neyi çözer?",
        paragraphs: [
          "Çoğu okulda yoklama kâğıt defterde, ders programı bir Excel dosyasında, veli iletişimi mesaj gruplarında, tahsilat ise ayrı bir muhasebe tablosunda durur. Bilgi dört ayrı yerde olunca kimse aynı anda aynı şeyi görmez: müdür devamsızlığı gün sonunda öğrenir, veli ödevden haberdar olmaz, öğretmen değişen programı koridordaki çıktıdan takip eder.",
          "Okul yönetim sistemi bu kayıtları tek bir yere taşır. OGTA'da öğretmenin aldığı yoklama aynı anda müdürün ekranına ve velinin telefonuna düşer; yayınlanan ders programı öğretmenin, öğrencinin ve velinin ekranında aynı anda güncellenir. Aynı bilgi ikinci kez yazılmaz."
        ]
      },
      {
        title: "OGTA'da hangi modüller var?",
        paragraphs: [
          "Öğrenci, sınıf ve öğretmen kayıtları sistemin temelidir. Mevcut öğrenci listenizi Excel ya da CSV dosyasından toplu olarak içe aktarabilirsiniz; aktarım önce doğrulanır, hatalı satırlar gösterilir ve yanlış bir aktarım geri alınabilir.",
          "Bu temelin üstünde ders bazlı yoklama, kural denetimli ders programı, ödev verme ve teslim alma, sınav ve not girişi, gelişim raporu (PDF), duyurular, taksit ve tahsilat takibi, canlı konumlu servis takibi, yemek menüsü, kulüp ve etüt kayıtları çalışır. Okul personeline görev atayıp takibini de aynı yerden yaparsınız.",
          "ogta.ai asistanı bu modüllerin üstünde çalışır: \"bugün yoklaması eksik sınıf var mı?\" gibi sorulara okulun kendi verisinden cevap verir, duyuru taslağı hazırlar. Kayıt değiştiren her işlem sizin onayınızdan geçer."
        ]
      },
      {
        title: "Kurulum ve geçiş nasıl olur?",
        paragraphs: [
          "OGTA bulut tabanlıdır; okula sunucu kurulmaz, bilgisayarlara program yüklenmez. Web paneli tarayıcıdan açılır, mobil uygulama telefon ve tablette çalışır.",
          "Geçiş genellikle şu sırayla ilerler: sınıflar ve öğretmenler tanımlanır, öğrenci listesi içe aktarılır, veli hesapları açılır, ders programı girilir ve yayınlanır. Bu noktadan sonra öğretmenler ilk dersten itibaren yoklama alabilir."
        ]
      },
      {
        title: "Veri güvenliği",
        paragraphs: [
          "Her kurumun verisi diğerlerinden ayrı tutulur. Erişim role göre sınırlıdır: bir öğretmen yalnızca kendi sınıflarını, bir veli yalnızca kendi çocuğunu görür. Hassas işlemler kimin ne zaman yaptığıyla birlikte kayıt altına alınır.",
          "Hesaplar cihaz bazlı oturumla korunur; kullanıcı tüm cihazlardaki oturumlarını tek adımda kapatabilir. Kişisel verilerin işlenmesine dair ayrıntılar KVKK aydınlatma metnimizde yer alır."
        ]
      }
    ],
    roles: [
      { role: "Müdür ve idare", text: "Günün yoklama durumu, sınıflar, öğretmenler, ders programı, tahsilat ve servisler tek panelde." },
      { role: "Öğretmen", text: "Sıradaki dersi, yoklaması, ödevleri ve not girişi; telefondan ya da bilgisayardan." },
      { role: "Veli", text: "Çocuğunun devamsızlığı, ödevleri, notları, programı, ödemeleri ve servisinin konumu." },
      { role: "Öğrenci", text: "Bugünkü dersleri, bekleyen ödevleri ve aldığı notlar; ödevini uygulamadan teslim eder." },
      { role: "Okul personeli", text: "Kendisine atanan görevler ve yetki verilen bölümler." },
      { role: "Servis şoförü", text: "Güzergâhı ve seferi; seferi başlatır, konum velilerle paylaşılır." }
    ],
    comparisonRows: [
      { label: "Yoklama", ogta: "Derste telefondan alınır, anında müdüre ve veliye ulaşır", legacy: "Kâğıt defter; gün sonunda toplanır" },
      { label: "Ders programı", ogta: "Çakışmalar denetlenir, tek adımda yayınlanır", legacy: "Excel dosyası ve panoya asılan çıktı" },
      { label: "Veli iletişimi", ogta: "Duyuru ve bildirim doğru veliye gider", legacy: "Mesaj grupları; kimin okuduğu belli değil" },
      { label: "Tahsilat", ogta: "Taksit planı, ödeme ve gecikme tek ekranda", legacy: "Ayrı tablo ya da defter" },
      { label: "Servis", ogta: "Veli servisi haritada canlı izler", legacy: "Şoförü telefonla aramak" }
    ],
    features: [
      { title: "Tek kayıt, herkes için aynı", text: "Bir bilgi bir kez girilir; müdür, öğretmen ve veli aynı güncel veriyi görür." },
      { title: "Toplu öğrenci aktarımı", text: "Excel ya da CSV listesi doğrulanarak içe alınır, gerekirse geri alınır." },
      { title: "Web ve mobil", text: "Aynı hesapla tarayıcıdan, telefondan ve tabletten kullanılır." },
      { title: "PDF raporlar", text: "Yoklama raporu, gelişim raporu ve tahsilat makbuzu hazır çıkar." },
      { title: "Rol bazlı erişim", text: "Her kullanıcı yalnızca kendi yetkisindeki öğrenciyi ve bölümü görür." },
      { title: "ogta.ai asistanı", text: "Okulun kendi verisinden soru cevaplar, taslak hazırlar; son karar sizde kalır." }
    ],
    faq: [
      {
        question: "Okul yönetim sistemi ile okul otomasyon sistemi aynı şey mi?",
        answer:
          "Günlük kullanımda aynı ihtiyacı anlatırlar: okulun yoklama, program, not ve veli iletişimi gibi işlerini tek yazılımda yürütmek. \"Okul yazılımı\" ve \"okul otomasyonu\" da aynı ürün türü için kullanılır. OGTA bu ihtiyacın tamamını karşılar."
      },
      {
        question: "OGTA e-Okul'un yerine mi geçer?",
        answer:
          "Hayır. e-Okul, Millî Eğitim Bakanlığı'nın resmî kayıt sistemidir ve resmî işlemler orada yapılmaya devam eder. OGTA okulun kendi iç işleyişini ve veliyle günlük iletişimini yönetir; e-Okul ile otomatik veri alışverişi yapmaz."
      },
      {
        question: "Hangi kurumlar kullanabilir?",
        answer: "Özel okullar, kolejler, kurs ve etüt merkezleri. Sınıf, ders ve öğretmen yapısı olan her eğitim kurumuna uyar."
      },
      {
        question: "Mevcut öğrenci listemizi nasıl taşırız?",
        answer:
          "Excel ya da CSV dosyanızı yüklersiniz. Sistem satırları kontrol eder, eksik ya da hatalı olanları gösterir; siz onaylayınca kayıtlar oluşur. Yanlış bir aktarımı geri alabilirsiniz."
      },
      {
        question: "Fiyatlandırma nasıl?",
        answer:
          "Öğrenci başına yıllık lisansla çalışır ve üç paket vardır. Güncel paketler lisanslama sayfasında yer alır; kurumunuza özel teklif için iletişim formunu kullanabilirsiniz."
      }
    ],
    related: ["/ogrenci-takip-sistemi", "/okul-takip-sistemi", "/yoklama-sistemi", "/ozel-okul-yazilimi"]
  },
  {
    slug: "ogrenci-takip-sistemi",
    path: "/ogrenci-takip-sistemi",
    category: "takip",
    sitemapPriority: 0.97,
    title: "Öğrenci Takip Sistemi | OGTA — Devamsızlık, Ödev ve Not Takibi",
    metaDescription:
      "OGTA öğrenci takip sistemi: her öğrencinin devamsızlığı, ödevleri, notları ve gelişim raporu tek profilde. Öğretmen girer, veli ve öğrenci telefonundan takip eder.",
    h1: "Öğrenci Takip Sistemi",
    shortLabel: "Öğrenci takip sistemi",
    summary: "Her öğrencinin devamsızlığı, ödevleri, notları ve gelişimi tek profilde; veli de aynı bilgiyi görür.",
    lead:
      "OGTA öğrenci takip sistemi, bir öğrenciyle ilgili dağınık duran bilgiyi tek profilde toplar: hangi derse girmedi, hangi ödevi teslim etmedi, son sınavdan kaç aldı. Öğretmen bilgiyi bir kez girer; müdür, veli ve öğrencinin kendisi aynı kaydı kendi ekranından görür.",
    screenshotKeys: ["teacher-homework"],
    sections: [
      {
        title: "Öğrenci takip sistemi nedir?",
        paragraphs: [
          "Öğrenci takip sistemi, bir öğrencinin okuldaki durumunu düzenli ve tek yerden izlemeyi sağlayan yazılımdır. \"Takip\" üç soruya cevap verir: öğrenci derse geliyor mu, verilen işi yapıyor mu ve öğrendiği ölçülebiliyor mu.",
          "Bu üç sorunun cevabı çoğu okulda üç ayrı kişide durur: devamsızlık idarede, ödev durumu dersin öğretmeninde, notlar sınav kâğıtlarında. Veli hangisini soracaksa ayrı bir kişiyi aramak zorunda kalır. OGTA üçünü aynı öğrenci profilinde birleştirir."
        ]
      },
      {
        title: "Öğrenci profilinde neler var?",
        paragraphs: [
          "Devam durumu: öğrencinin ders ders yoklama kayıtları ve dönem içindeki devamsızlık özeti. Geldi, gelmedi, geç kaldı ve izinli ayrı ayrı tutulur.",
          "Ödevler: verilen ödevler, teslim tarihi, öğrencinin teslim edip etmediği, öğretmenin verdiği puan ve geri bildirim.",
          "Akademik durum: sınav ve değerlendirme sonuçları, ders bazında ortalama ve PDF olarak alınabilen gelişim raporu.",
          "Okul yaşamı: ders programı, katıldığı kulüpler, etüt kayıtları ve varsa servis bilgisi. Öğretmen gözlemleri de aynı profile işlenir."
        ]
      },
      {
        title: "Veli öğrenciyi nasıl takip eder?",
        paragraphs: [
          "Veli kendi hesabıyla giriş yapar ve yalnızca kendi çocuğunu görür. Birden fazla çocuğu olan veli tek hesapla çocuklar arasında geçiş yapar.",
          "Çocuğu bir derse girmediğinde, yeni ödev verildiğinde ya da ödev notlandığında veliye bildirim gider. Veli hangi bildirimleri almak istediğini kendi ayarlarından seçer."
        ]
      },
      {
        title: "Erken fark etmek",
        paragraphs: [
          "Tek tek bakıldığında önemsiz görünen işaretler bir arada anlam kazanır: iki haftadır artan devamsızlık, üst üste teslim edilmeyen ödevler, düşen sınav sonuçları. Bu kayıtlar aynı profilde durduğu için sınıf öğretmeni ve idare tabloyu erkenden görür ve veliyle zamanında konuşabilir."
        ]
      }
    ],
    steps: [
      { title: "Öğretmen girer", text: "Yoklamayı derste alır, ödevi verir, notu yazar. Her biri birkaç dokunuş sürer." },
      { title: "Profil güncellenir", text: "Kayıt öğrencinin profiline o anda işlenir; ayrıca bir yere aktarmak gerekmez." },
      { title: "Veli ve öğrenci görür", text: "Bildirim gider; veli ve öğrenci ayrıntıyı kendi ekranından açar." },
      { title: "İdare izler", text: "Müdür sınıf ve okul genelindeki tabloyu görür, gerektiğinde tek öğrenciye iner." }
    ],
    roles: [
      { role: "Öğretmen", text: "Kendi sınıflarındaki öğrencilerin yoklamasını, ödevini ve notunu girer ve görür." },
      { role: "Veli", text: "Çocuğunun devamsızlığını, ödevlerini, notlarını, programını ve ödemelerini takip eder." },
      { role: "Öğrenci", text: "Bugünkü derslerini, bekleyen ödevlerini ve notlarını görür; ödevini uygulamadan teslim eder." },
      { role: "Müdür", text: "Bütün öğrencilerin profiline, sınıf özetlerine ve raporlara ulaşır." }
    ],
    features: [
      { title: "Tek öğrenci profili", text: "Devamsızlık, ödev, not ve okul yaşamı aynı sayfada." },
      { title: "Anlık veli bildirimi", text: "Devamsızlık ve ödev sonuçları veliye uygulama bildirimi olarak gider." },
      { title: "Gelişim raporu", text: "Öğrencinin dönem içindeki durumu PDF rapor olarak alınır." },
      { title: "Ödev teslimi", text: "Öğrenci ödevini dosya ekleyerek teslim eder; öğretmen puan ve geri bildirim yazar." },
      { title: "Öğrenci arama", text: "İsimle arayıp saniyeler içinde doğru öğrencinin profiline ulaşılır." },
      { title: "Yetkiye göre görünüm", text: "Veli yalnızca kendi çocuğunu, öğretmen yalnızca kendi sınıflarını görür." }
    ],
    faq: [
      {
        question: "Öğrenci takip sistemi ile okul takip sistemi arasındaki fark nedir?",
        answer:
          "Öğrenci takibi tek bir öğrenciye bakar: devamsızlığı, ödevleri, notları. Okul takibi kurumun bütününe bakar: hangi sınıfın yoklaması eksik, devam oranı nerede düşüyor. OGTA'da ikisi aynı veriyi kullanır."
      },
      {
        question: "Veliler ayrı ücret öder mi?",
        answer: "Hayır. Veli ve öğrenci hesapları okulun lisansına dahildir."
      },
      {
        question: "Veli başka öğrencilerin bilgisini görebilir mi?",
        answer: "Hayır. Veli hesabı yalnızca kendisine bağlı öğrencilerin bilgisine erişir."
      },
      {
        question: "Telefondan kullanılabiliyor mu?",
        answer: "Evet. Veli, öğrenci ve öğretmen mobil uygulamadan; idare hem web panelinden hem mobilden kullanır."
      }
    ],
    related: ["/okul-takip-sistemi", "/yoklama-sistemi", "/veli-takip-sistemi", "/blog/ogrenci-takip-sistemi-nedir"]
  },
  {
    slug: "okul-takip-sistemi",
    path: "/okul-takip-sistemi",
    category: "takip",
    sitemapPriority: 0.96,
    title: "Okul Takip Sistemi | OGTA — Yoklama, Devam ve Operasyon Takibi",
    metaDescription:
      "OGTA okul takip sistemi: hangi sınıfın yoklaması alındı, devam oranı nerede düşüyor, hangi taksit gecikti, servis nerede. Müdür okulun gününü tek ekrandan takip eder.",
    h1: "Okul Takip Sistemi",
    shortLabel: "Okul takip sistemi",
    summary: "Müdür okulun gününü tek ekrandan izler: yoklama durumu, devam oranı, tahsilat ve servisler.",
    lead:
      "OGTA okul takip sistemi, bir okul müdürünün gün içinde sorduğu sorulara tek ekrandan cevap verir: bugün kaç öğrenci yok, hangi sınıfın yoklaması henüz alınmadı, hangi ödeme gecikti, servis yola çıktı mı. Cevaplar öğretmenlerin ve şoförlerin o anda girdiği kayıtlardan gelir; ayrıca rapor hazırlamak gerekmez.",
    screenshotKeys: ["principal-reports"],
    sections: [
      {
        title: "Okul takibi neden zor?",
        paragraphs: [
          "Okulda takip edilmesi gereken bilgi çoktur ve farklı kişilerdedir. Yoklama öğretmende, devamsızlık dökümü idarede, tahsilat muhasebede, servis bilgisi şoförde durur. Müdür bütün resmi görmek için herkesten ayrı ayrı bilgi toplamak zorunda kalır ve gördüğü resim çoğu zaman dünün resmidir.",
          "Okul takip sistemi bu bilgiyi kaynağında toplar. Öğretmen yoklamayı aldığı anda, muhasebe ödemeyi işlediği anda, şoför seferi başlattığı anda bilgi müdürün ekranına ulaşır."
        ]
      },
      {
        title: "Müdür panelinde neler görünür?",
        paragraphs: [
          "Günün yoklaması: okul genelinde gelen ve gelmeyen öğrenci sayısı, yoklaması tamamlanan ve bekleyen dersler. Sınıfa tıklayarak ders ders ayrıntıya inilir.",
          "Sınıflar ve öğretmenler: her sınıfın mevcudu, programı ve devam durumu; her öğretmenin dersleri ve yoklama tamamlama durumu.",
          "Tahsilat: öğrencilerin taksit planları, alınan ödemeler ve vadesi geçen taksitler.",
          "Servisler: o anda yolda olan seferler haritada görünür; seferin başladığı, öğrencilerin bindiği ve indiği anlar kayda geçer."
        ]
      },
      {
        title: "Raporlar",
        paragraphs: [
          "Yoklama raporu seçtiğiniz tarih aralığı ve sınıf için PDF olarak alınır. Öğrenci gelişim raporu, tahsilat makbuzu ve servis sefer raporu da aynı şekilde hazır çıkar; toplantıya ya da veli görüşmesine giderken elle tablo hazırlamazsınız."
        ]
      },
      {
        title: "Okul personeli ve görev takibi",
        paragraphs: [
          "Okul takibi yalnızca öğrenciyle ilgili değildir. OGTA'da okul personeline görev atanır, görevin durumu izlenir. Müdür yardımcısına ya da bir personele belirli bölümler için yetki devredilebilir; böylece herkes yalnızca sorumlu olduğu işi görür."
        ]
      }
    ],
    useCases: [
      {
        title: "Sabah — ilk ders",
        description:
          "Öğretmenler ilk dersin yoklamasını telefondan alır. Müdür hangi sınıfların tamamladığını, hangilerinin beklediğini panelden görür."
      },
      {
        title: "Öğle — devam durumu",
        description:
          "Günün devamsızlık tablosu netleşir. Gelmeyen öğrencilerin velilerine bildirim çoktan gitmiştir; idare kimseyi tek tek aramaz."
      },
      {
        title: "Çıkış — servisler",
        description:
          "Şoförler seferi başlatır. İdare ve veliler servisin konumunu haritada izler; sefer bitince kayıt kapanır."
      }
    ],
    comparisonRows: [
      { label: "Yoklama durumu", ogta: "Ders bazında, o anda", legacy: "Defterler toplandıktan sonra" },
      { label: "Devamsızlık dökümü", ogta: "Sınıf ve öğrenci kırılımında hazır", legacy: "Elle sayılır" },
      { label: "Veliye haber", ogta: "Yoklama alınınca bildirim gider", legacy: "Telefonla tek tek aranır" },
      { label: "Tahsilat", ogta: "Geciken taksitler listelenir", legacy: "Tablodan satır satır bakılır" },
      { label: "Servis", ogta: "Haritada canlı konum", legacy: "Şoför aranır" }
    ],
    features: [
      { title: "Günlük özet", text: "Okulun o günkü yoklama ve devam durumu açılış ekranında." },
      { title: "Sınıf kırılımı", text: "Okul genelinden sınıfa, sınıftan öğrenciye tek tıkla inilir." },
      { title: "Tahsilat takibi", text: "Taksit planı, ödeme ve gecikme aynı ekranda; makbuz PDF olarak çıkar." },
      { title: "Canlı servis haritası", text: "Yoldaki seferler ve sefer geçmişi idarenin önünde." },
      { title: "Personel görevleri", text: "Görev atanır, durumu izlenir, yetki devredilir." },
      { title: "Hazır PDF raporlar", text: "Yoklama, gelişim ve sefer raporları elle hazırlanmadan alınır." }
    ],
    faq: [
      {
        question: "Okul takip sistemi kimler için?",
        answer:
          "Öncelikle müdür, müdür yardımcıları ve idari ekip için. Öğretmen, veli ve şoför kendi işini yaparken sisteme girdiği bilgiyle bu tabloyu besler."
      },
      {
        question: "Okul takip sistemi mobilde çalışır mı?",
        answer: "Evet. Müdür paneli hem tarayıcıda hem telefonda ve tablette kullanılır."
      },
      {
        question: "Excel ile takip etmekten farkı ne?",
        answer:
          "Excel'de bilgiyi birinin toplayıp yazması gerekir ve dosya güncel olduğu kadar doğrudur. OGTA'da bilgi işi yapan kişi tarafından o anda girilir; tablo kendiliğinden günceldir ve aynı anda herkes aynısını görür."
      },
      {
        question: "Birden fazla kampüsü olan kurumlar kullanabilir mi?",
        answer:
          "Her kurumun verisi ayrı tutulur. Birden fazla kampüsün nasıl yapılandırılacağı kurumunuzun yapısına göre demo görüşmesinde planlanır."
      }
    ],
    related: ["/ogrenci-takip-sistemi", "/okul-yonetim-sistemi", "/yoklama-sistemi", "/okul-servis-takip-sistemi"]
  },
  {
    slug: "yoklama-sistemi",
    path: "/yoklama-sistemi",
    category: "modul",
    sitemapPriority: 0.94,
    title: "Yoklama ve Devamsızlık Takip Sistemi | OGTA",
    metaDescription:
      "OGTA yoklama sistemi: öğretmen sıradaki dersin yoklamasını telefondan birkaç dokunuşla alır, devamsızlık veliye anında bildirilir. Ders bazlı devamsızlık takibi ve PDF rapor.",
    h1: "Yoklama ve Devamsızlık Takip Sistemi",
    shortLabel: "Yoklama sistemi",
    summary: "Öğretmen yoklamayı derste telefondan alır; devamsızlık veliye anında bildirilir, döküm hazır çıkar.",
    lead:
      "OGTA yoklama sisteminde öğretmen uygulamayı açtığında sıradaki dersi ve o dersin sınıf listesi hazır gelir. Gelmeyen öğrenciyi işaretler, kaydeder. Devamsızlık öğrencinin profiline işlenir, müdürün ekranına düşer ve veliye bildirim gider.",
    screenshotKeys: ["principal-attendance", "guardian-attendance"],
    sections: [
      {
        title: "Dijital yoklama nasıl alınır?",
        paragraphs: [
          "Sistem ders programını bildiği için öğretmenin sınıf ya da ders seçmesi gerekmez; o saatteki ders kendiliğinden açılır. Yoklama, dersin başlamasına 10 dakika kala açılır ve ders bittikten 10 dakika sonrasına kadar alınabilir; böylece kayıt gerçekten ders sırasında tutulur.",
          "Her öğrenci için dört durum vardır: geldi, gelmedi, geç kaldı ve izinli. Öğretmen yoklamayı tamamladığında kayıt kesinleşir; sonradan düzeltme gerekirse yoklama yeniden açılır ve kimin ne zaman değiştirdiği kayıt altında kalır."
        ]
      },
      {
        title: "Devamsızlık takibi",
        paragraphs: [
          "Yoklama ders bazında tutulduğu için devamsızlık da ders bazında izlenir: öğrenci bütün gün mü yoktu, yalnızca ilk iki derse mi girmedi, belli olur.",
          "Müdür okul genelindeki devamsızlığı sınıf sınıf görür; bir öğrencinin dönem içindeki devamsızlık özeti profilinde durur. Seçilen tarih aralığı için yoklama raporu PDF olarak alınır.",
          "OGTA okulun kendi iç devamsızlık takibini yapar. Resmî devamsızlık kayıtları e-Okul'a ayrıca işlenmeye devam eder."
        ]
      },
      {
        title: "Veli ne zaman haberdar olur?",
        paragraphs: [
          "Öğretmen yoklamayı kaydettiği anda, gelmeyen öğrencinin velisine uygulama bildirimi gider. Veli uygulamada çocuğunun hangi derse girmediğini ve dönem içindeki devam durumunu görür.",
          "İdarenin veliyi telefonla araması ya da gün sonunda liste hazırlaması gerekmez."
        ]
      }
    ],
    steps: [
      { title: "Ders hazır gelir", text: "Öğretmen uygulamayı açar; o saatteki ders ve sınıf listesi ekrandadır." },
      { title: "Durumlar işaretlenir", text: "Her öğrenci için geldi, gelmedi, geç kaldı ya da izinli seçilir." },
      { title: "Yoklama tamamlanır", text: "Kayıt kesinleşir ve öğrenci profillerine işlenir." },
      { title: "Bildirim gider", text: "Müdür panelde görür, gelmeyen öğrencinin velisine bildirim ulaşır." }
    ],
    features: [
      { title: "Sıradaki ders hazır", text: "Ders programına göre doğru sınıf listesi kendiliğinden açılır." },
      { title: "Dört durum", text: "Geldi, gelmedi, geç kaldı ve izinli ayrı ayrı tutulur." },
      { title: "Anında veli bildirimi", text: "Devamsızlık kaydedildiği anda veliye ulaşır." },
      { title: "Müdür görünümü", text: "Hangi dersin yoklaması alındı, hangisi bekliyor; tek ekranda." },
      { title: "Düzeltme kaydı", text: "Yoklama yeniden açılabilir; yapılan değişiklik izlenir." },
      { title: "PDF yoklama raporu", text: "Tarih aralığı ve sınıfa göre döküm hazır çıkar." }
    ],
    faq: [
      {
        question: "Yoklama sistemi internetsiz çalışır mı?",
        answer: "İnternet bağlantısı gerekir. Okulda Wi-Fi yoksa telefonun mobil verisiyle de yoklama alınır."
      },
      {
        question: "Yoklamayı kimler alabilir?",
        answer: "Dersin öğretmeni kendi dersinin yoklamasını alır. İdare bütün sınıfların yoklamasını görebilir."
      },
      {
        question: "Yanlış girilen yoklama düzeltilebilir mi?",
        answer: "Evet. Yoklama yeniden açılıp düzeltilir; değişikliği kimin ne zaman yaptığı kayıtta kalır."
      },
      {
        question: "Devamsızlık e-Okul'a otomatik işleniyor mu?",
        answer: "Hayır. OGTA okulun iç takibini ve veli bilgilendirmesini yapar; e-Okul'a kayıt ayrıca girilir."
      }
    ],
    related: ["/ogrenci-takip-sistemi", "/okul-takip-sistemi", "/veli-takip-sistemi", "/blog/devamsizlik-takibi-nasil-yapilir"]
  },
  {
    slug: "veli-takip-sistemi",
    path: "/veli-takip-sistemi",
    category: "takip",
    sitemapPriority: 0.93,
    title: "Veli Takip Sistemi ve Veli Bilgilendirme Uygulaması | OGTA",
    metaDescription:
      "OGTA veli takip sistemi: veli çocuğunun devamsızlığını, ödevlerini, notlarını, ders programını, ödemelerini ve servisinin konumunu telefonundan takip eder. Okul duyuruları doğru veliye gider.",
    h1: "Veli Takip Sistemi",
    shortLabel: "Veli takip sistemi",
    summary: "Veli çocuğunun devamsızlığını, ödevini, notunu ve servisini telefonundan görür; okul aranmaz.",
    lead:
      "OGTA veli uygulaması, velinin okula sorduğu soruların cevabını telefonuna getirir: çocuğum bugün okulda mıydı, ödevi var mı, sınavdan kaç aldı, servis nerede. Okul tarafında ise duyurular mesaj gruplarına değil, doğrudan ilgili veliye gider.",
    screenshotKeys: ["guardian-overview"],
    sections: [
      {
        title: "Veli uygulamada neleri görür?",
        paragraphs: [
          "Devam durumu: çocuğunun hangi derslere girdiği, hangisine girmediği ve dönem içindeki devamsızlık özeti.",
          "Ödevler ve notlar: verilen ödevler, teslim durumu, öğretmenin verdiği puan ve geri bildirim; sınav sonuçları ve gelişim raporu.",
          "Ders programı ve okul yaşamı: haftalık program, günün yemek menüsü, çocuğun kulüp ve etüt kayıtları.",
          "Ödemeler: taksit planı, ödenen ve bekleyen taksitler.",
          "Servis: çocuğun servisi yoldayken konumu haritada canlı görünür."
        ]
      },
      {
        title: "Mesaj grupları yerine düzenli iletişim",
        paragraphs: [
          "Sınıf mesaj gruplarında önemli duyuru sohbetin arasında kaybolur, herkes herkesin numarasını görür ve kimin okuduğu bilinmez. OGTA'da okul duyuruyu yazar, kime gideceğini seçer: bütün okul, bir sınıf ya da belirli bir grup. Göndermeden önce duyurunun kaç kişiye ulaşacağını görür.",
          "Sık kullanılan duyurular şablon olarak saklanır. Veli duyuruyu bildirim olarak alır ve uygulamada geçmiş duyurulara dönüp bakabilir."
        ]
      },
      {
        title: "Birden fazla çocuk, tek hesap",
        paragraphs: [
          "Aynı okulda birden fazla çocuğu olan veli tek hesapla giriş yapar ve çocuklar arasında geçiş yapar. Hangi bildirimleri almak istediğini kendi ayarlarından belirler."
        ]
      }
    ],
    roles: [
      { role: "Veli", text: "Yalnızca kendi çocuğunun bilgisini görür; bildirim tercihlerini kendisi yönetir." },
      { role: "Öğretmen", text: "Yoklamayı, ödevi ve notu girer; veliye ayrıca haber vermesi gerekmez." },
      { role: "İdare", text: "Veli hesaplarını açar, duyuruları hedef kitlesiyle birlikte gönderir." }
    ],
    features: [
      { title: "Devamsızlık bildirimi", text: "Çocuk derse girmediğinde veliye o anda bildirim gider." },
      { title: "Ödev ve not takibi", text: "Verilen ödev, teslim durumu ve alınan puan veli ekranında." },
      { title: "Hedefli duyuru", text: "Duyuru okulun tamamına, bir sınıfa ya da seçilen gruba gönderilir." },
      { title: "Ödeme görünümü", text: "Veli taksit planını ve ödeme durumunu uygulamadan izler." },
      { title: "Canlı servis takibi", text: "Servis yoldayken konumu haritada görünür." },
      { title: "Bildirim tercihleri", text: "Veli hangi konularda bildirim alacağını kendisi seçer." }
    ],
    faq: [
      {
        question: "Veli takip sistemi veliye ücretli mi?",
        answer: "Hayır. Veli hesapları okulun lisansına dahildir; veliden ayrıca ücret alınmaz."
      },
      {
        question: "Veli hesabını kim açar?",
        answer: "Okul idaresi açar ve öğrenciyle eşleştirir. Veli ilk girişte kendi şifresini belirler."
      },
      {
        question: "Anne ve baba ayrı hesap kullanabilir mi?",
        answer: "Evet. Bir öğrenciye birden fazla veli hesabı bağlanabilir."
      }
    ],
    related: ["/ogrenci-takip-sistemi", "/yoklama-sistemi", "/okul-servis-takip-sistemi", "/blog/okul-veli-iletisimi"]
  },
  {
    slug: "ders-programi-yazilimi",
    path: "/ders-programi-yazilimi",
    category: "modul",
    sitemapPriority: 0.92,
    title: "Ders Programı Yazılımı | OGTA — Çakışmasız Ders Programı",
    metaDescription:
      "OGTA ders programı yazılımı: öğretmen müsaitliği ve ders saatlerine göre programı otomatik oluşturur, çakışmaları gösterir, tek adımda yayınlar. Öğretmen, öğrenci ve veli güncel programı görür.",
    h1: "Ders Programı Yazılımı",
    shortLabel: "Ders programı yazılımı",
    summary: "Program öğretmen müsaitliğine göre otomatik oluşur, çakışmalar gösterilir, tek adımda yayınlanır.",
    lead:
      "OGTA ders programı yazılımı, dönem başının en uzun işini kısaltır. Hangi sınıfın hangi dersten haftada kaç saat alacağını ve öğretmenlerin müsait olduğu saatleri girersiniz; sistem programı oluşturur ve çakışan yerleri gösterir. Yayınladığınız anda öğretmen, öğrenci ve veli kendi programını telefonunda görür.",
    screenshotKeys: ["principal-schedule"],
    sections: [
      {
        title: "Ders programı hazırlamak neden uzun sürer?",
        paragraphs: [
          "Ders programı birbirine bağlı kısıtların bulmacasıdır: bir öğretmen aynı saatte iki sınıfta olamaz, bir sınıf aynı saatte iki ders alamaz, yarı zamanlı öğretmen yalnızca belli günlerde gelir. Tabloda bir dersi kaydırdığınızda başka bir yerde çakışma oluşur ve bunu gözle yakalamak zordur.",
          "Elle hazırlanan programın bir sorunu daha vardır: değişiklik. Dönem içinde bir öğretmen değiştiğinde dosya yeniden düzenlenir, çıktı yeniden asılır ve eski sürüm bir yerlerde kalmaya devam eder."
        ]
      },
      {
        title: "OGTA'da program nasıl oluşturulur?",
        paragraphs: [
          "Önce girdiler tanımlanır: her sınıfın hangi dersten haftada kaç saat alacağı ve her öğretmenin müsait olduğu gün ve saatler. Öğretmen müsaitlikleri toplu olarak da girilebilir.",
          "Sistem bu girdilerle programı otomatik oluşturur. Oluşan program doğrulanır; öğretmen ya da sınıf çakışması varsa liste halinde gösterilir. Dersleri elle taşıyarak düzeltme yapabilirsiniz.",
          "Program hazır olduğunda yayınlanır. Bir sonraki dönem için mevcut programı kopyalayıp üzerinde değişiklik yapabilirsiniz; yapılan değişikliklerin geçmişi tutulur."
        ]
      },
      {
        title: "Program yayınlandıktan sonra",
        paragraphs: [
          "Öğretmen kendi haftalık programını, öğrenci ve veli sınıfın programını uygulamada görür. Panoya çıktı asmak ya da dosya göndermek gerekmez.",
          "Ders programı yoklamayla bağlantılıdır: öğretmen uygulamayı açtığında o saatteki dersin yoklaması hazır gelir. Program değiştiğinde yoklama ekranı da kendiliğinden doğru sınıfı gösterir."
        ]
      }
    ],
    steps: [
      { title: "Girdileri tanımlayın", text: "Sınıfların haftalık ders saatleri ve öğretmen müsaitlikleri girilir." },
      { title: "Programı oluşturun", text: "Sistem kısıtlara göre programı otomatik yerleştirir." },
      { title: "Çakışmaları giderin", text: "Çakışan dersler listelenir; elle taşıyarak düzeltirsiniz." },
      { title: "Yayınlayın", text: "Program herkesin ekranında aynı anda güncellenir." }
    ],
    features: [
      { title: "Otomatik yerleştirme", text: "Ders saatleri ve müsaitliklere göre program oluşturulur." },
      { title: "Çakışma denetimi", text: "Öğretmen ve sınıf çakışmaları yayınlamadan önce gösterilir." },
      { title: "Öğretmen müsaitliği", text: "Gün ve saat bazında girilir; toplu güncelleme yapılabilir." },
      { title: "Tek adımda yayın", text: "Yayınlanan program öğretmen, öğrenci ve velide anında görünür." },
      { title: "Kopyalama ve geçmiş", text: "Mevcut program kopyalanır; değişikliklerin kaydı tutulur." },
      { title: "Yoklamayla bağlantı", text: "Sıradaki dersin yoklaması programdan gelir." }
    ],
    faq: [
      {
        question: "Program tamamen otomatik mi oluşuyor?",
        answer:
          "Sistem girdilere göre bir program oluşturur ve çakışmaları gösterir. Son düzenleme sizdedir: dersleri elle taşıyabilir, hazır olduğunda yayınlarsınız."
      },
      {
        question: "Dönem ortasında program değişirse ne olur?",
        answer: "Değişikliği yapıp yeniden yayınlarsınız; herkes güncel programı görür ve yapılan değişiklik kayıtta kalır."
      },
      {
        question: "Mevcut Excel programımız aktarılabilir mi?",
        answer: "Mevcut programınızın nasıl taşınacağı demo sürecinde kurumunuzun yapısına göre planlanır."
      }
    ],
    related: ["/yoklama-sistemi", "/okul-yonetim-sistemi", "/blog/ders-programi-nasil-hazirlanir", "/okul-takip-sistemi"]
  },
  {
    slug: "okul-servis-takip-sistemi",
    path: "/okul-servis-takip-sistemi",
    category: "modul",
    sitemapPriority: 0.92,
    title: "Okul Servis Takip Sistemi | OGTA — Canlı Konum ve Veli Bildirimi",
    metaDescription:
      "OGTA okul servis takip sistemi: şoför seferi telefondan başlatır, veli servisi haritada canlı izler. Güzergâh, durak, araç ve sefer kayıtları okul panelinde.",
    h1: "Okul Servis Takip Sistemi",
    shortLabel: "Okul servis takip sistemi",
    summary: "Şoför seferi başlatır, veli servisi haritada canlı izler; güzergâh ve sefer kayıtları okulda.",
    lead:
      "OGTA servis takibi için araca cihaz takılmaz; şoförün telefonu yeterlidir. Şoför seferi uygulamadan başlatır, konum yalnızca sefer süresince paylaşılır. Veli çocuğunun servisini haritada canlı izler, okul bütün seferleri tek ekranda görür.",
    sections: [
      {
        title: "Servis takibi neden gerekli?",
        paragraphs: [
          "Servis, okul gününün okulun en az gördüğü kısmıdır. Veli \"servis nerede, çocuğum bindi mi\" sorusunun cevabını şoförü ya da okulu arayarak öğrenir; trafikte gecikme olduğunda onlarca veli aynı anda aynı soruyu sorar.",
          "Servis takip sistemi bu soruyu ortadan kaldırır: veli uygulamayı açar ve servisin nerede olduğunu görür."
        ]
      },
      {
        title: "Okul tarafı: güzergâh, araç ve şoför",
        paragraphs: [
          "İdare araçları, şoförleri ve güzergâhları tanımlar. Güzergâh harita üzerinde durak durak çizilir ve öğrenciler duraklara atanır.",
          "Yolda olan seferler idarenin ekranında haritada görünür. Tamamlanan her seferin zaman çizelgesi saklanır ve sefer raporu PDF olarak alınır. Bir güzergâhta gecikme olacaksa ilgili velilere bildirim gönderilir."
        ]
      },
      {
        title: "Şoför tarafı",
        paragraphs: [
          "Şoför kendi hesabıyla giriş yapar ve yalnızca kendi güzergâhını görür. Seferi başlatır, öğrencilerin bindiğini ve indiğini işaretler, seferi bitirir.",
          "Konum paylaşımı sefer başladığında açılır, bittiğinde kapanır; şoförün sefer dışındaki konumu paylaşılmaz."
        ]
      },
      {
        title: "Veli tarafı",
        paragraphs: [
          "Veli yalnızca kendi çocuğunun servisini görür. Sefer başladığında servisin konumu haritada canlı olarak izlenir; çocuğun bindiği ve indiği bilgisi uygulamada görünür."
        ]
      }
    ],
    steps: [
      { title: "Güzergâh çizilir", text: "İdare durakları haritada belirler, öğrencileri duraklara atar." },
      { title: "Şoför seferi başlatır", text: "Telefonundan tek dokunuşla; konum paylaşımı açılır." },
      { title: "Veli izler", text: "Servisin konumu velinin telefonunda haritada görünür." },
      { title: "Sefer kapanır", text: "Şoför seferi bitirir; konum paylaşımı durur, kayıt saklanır." }
    ],
    features: [
      { title: "Ek cihaz gerekmez", text: "Şoförün telefonu yeterlidir; araca donanım takılmaz." },
      { title: "Canlı harita", text: "Veli ve idare servisi sefer boyunca haritada izler." },
      { title: "Güzergâh ve durak yönetimi", text: "Güzergâhlar haritada çizilir, öğrenciler duraklara atanır." },
      { title: "Biniş ve iniş kaydı", text: "Şoför öğrencinin bindiğini ve indiğini işaretler." },
      { title: "Gecikme bildirimi", text: "Gecikme durumunda güzergâhtaki velilere haber gider." },
      { title: "Sefer geçmişi", text: "Her seferin zaman çizelgesi saklanır, rapor PDF olarak alınır." }
    ],
    faq: [
      {
        question: "Servis takibi için araca cihaz takmak gerekiyor mu?",
        answer: "Hayır. Konum, şoförün telefonundaki OGTA uygulamasından sefer süresince paylaşılır."
      },
      {
        question: "Şoförün konumu sürekli izleniyor mu?",
        answer: "Hayır. Konum yalnızca şoför seferi başlattığında paylaşılır ve sefer bitince kapanır."
      },
      {
        question: "Veli başka servisleri görebilir mi?",
        answer: "Hayır. Veli yalnızca kendi çocuğunun atandığı servisi görür."
      },
      {
        question: "Servisi dışarıdan bir firma işletiyorsa kullanılabilir mi?",
        answer: "Evet. Okul, şoför için hesap açar; şoförün hangi firmaya bağlı olduğu önemli değildir."
      }
    ],
    related: ["/veli-takip-sistemi", "/okul-takip-sistemi", "/blog/okul-servisi-takibi", "/okul-yonetim-sistemi"]
  },
  {
    slug: "rehberlik-yazilimi",
    path: "/rehberlik-yazilimi",
    category: "modul",
    sitemapPriority: 0.88,
    title: "Rehberlik Yazılımı | OGTA — Gözlem, Görüşme Notu ve Destek Planı",
    metaDescription:
      "OGTA rehberlik yazılımı: öğretmen gözlemleri, görüşme notları, öğrenci dosyaları ve destek planları tek yerde. Hassas kayıtlara yalnızca yetkili rehber öğretmen erişir.",
    h1: "Rehberlik Yazılımı",
    shortLabel: "Rehberlik yazılımı",
    summary: "Öğretmen gözlemleri, görüşme notları ve destek planları gizliliği korunarak tek dosyada.",
    lead:
      "OGTA rehberlik modülü, rehber öğretmenin not defterinde ve dosya dolabında duran bilgiyi düzenli ve korumalı bir yere taşır. Öğretmenler gözlemlerini yapılandırılmış biçimde iletir; rehber öğretmen öğrenci dosyasını, görüşme notlarını ve destek planını aynı yerden yürütür.",
    screenshotKeys: ["guidance-overview"],
    sections: [
      {
        title: "Rehberlik servisinde bilgi nasıl dağılır?",
        paragraphs: [
          "Bir öğrenciyle ilgili ilk işareti çoğu zaman dersine giren öğretmen fark eder, ama bunu rehber öğretmene iletmenin düzenli bir yolu yoktur; koridorda söylenir, unutulur. Rehber öğretmenin görüşme notları kendi defterindedir ve bir öğrencinin geçmişine bakmak için sayfaları karıştırmak gerekir.",
          "Rehberlik yazılımı bu akışı düzenler: gözlem kayıtlı biçimde gelir, öğrencinin geçmişi tek dosyada durur, yapılacak iş bir plana bağlanır."
        ]
      },
      {
        title: "OGTA rehberlik modülünde neler var?",
        paragraphs: [
          "Öğretmen gözlemleri: öğretmen bir öğrenciyle ilgili gözlemini uygulamadan yazar; gözlem rehber öğretmene ulaşır.",
          "Öğrenci dosyası: rehber öğretmen öğrenci için dosya açar, görüşmeleri ve gelişmeleri zaman sırasıyla işler. Dosya kapatılabilir ve gerektiğinde yeniden açılır.",
          "Görüşme notları ve destek planları: her görüşmenin notu tutulur; öğrenci için hedefleri olan bir destek planı hazırlanır ve takip edilir.",
          "Erken uyarı: artan devamsızlık gibi işaretler rehber öğretmenin önüne liste olarak gelir. Dosya özeti ve görüşme notu PDF olarak alınabilir."
        ]
      },
      {
        title: "Gizlilik",
        paragraphs: [
          "Rehberlik kayıtları okuldaki en hassas veridir. OGTA'da bu kayıtlara yalnızca rehber öğretmen ve yetkili idareci erişir; dersin öğretmeni kendi yazdığı gözlemi görür, öğrencinin dosyasını görmez.",
          "Veliye yalnızca rehber öğretmenin paylaşmayı seçtiği bilgilendirme ulaşır. Kayıtlara kimin ne zaman eriştiği ve neyi değiştirdiği izlenir."
        ]
      }
    ],
    roles: [
      { role: "Rehber öğretmen", text: "Öğrenci dosyalarını, görüşme notlarını ve destek planlarını yürütür." },
      { role: "Öğretmen", text: "Gözlemini iletir; yalnızca kendi yazdığını görür." },
      { role: "Müdür", text: "Yetkisi dahilindeki dosya özetlerine ulaşır." },
      { role: "Veli", text: "Yalnızca kendisiyle paylaşılan bilgilendirmeyi görür." }
    ],
    features: [
      { title: "Yapılandırılmış gözlem", text: "Öğretmen gözlemini uygulamadan yazar, rehber öğretmene ulaşır." },
      { title: "Öğrenci dosyası", text: "Görüşmeler ve gelişmeler zaman sırasıyla tek dosyada." },
      { title: "Destek planı", text: "Öğrenci için hedefli plan hazırlanır ve takip edilir." },
      { title: "Erken uyarı listesi", text: "Dikkat gerektiren öğrenciler rehber öğretmenin önüne gelir." },
      { title: "Sınırlı erişim", text: "Kayıtları yalnızca yetkili roller görür; erişim izlenir." },
      { title: "PDF özet", text: "Dosya özeti ve görüşme notu rapor olarak alınır." }
    ],
    faq: [
      {
        question: "Rehberlik kayıtlarını öğretmenler görebilir mi?",
        answer: "Hayır. Öğretmen yalnızca kendi yazdığı gözlemi görür; öğrenci dosyası rehber öğretmene ve yetkili idareciye açıktır."
      },
      {
        question: "Veli rehberlik notlarını görür mü?",
        answer: "Görüşme notları veliye açık değildir. Veli yalnızca rehber öğretmenin paylaşmayı seçtiği bilgilendirmeyi görür."
      },
      {
        question: "Rehberlik modülü her pakette var mı?",
        answer: "Modüllerin paketlere dağılımı lisanslama sayfasında yer alır; kurumunuz için uygun paketi demo görüşmesinde birlikte belirleriz."
      }
    ],
    related: ["/ogrenci-takip-sistemi", "/okul-yonetim-sistemi", "/yoklama-sistemi", "/ozel-okul-yazilimi"]
  },
  {
    slug: "ozel-okul-yazilimi",
    path: "/ozel-okul-yazilimi",
    category: "kurum",
    sitemapPriority: 0.93,
    title: "Özel Okul ve Kolej Yazılımı | OGTA — Yönetim, Veli ve Tahsilat",
    metaDescription:
      "OGTA özel okul yazılımı: veli bilgilendirme, taksit ve tahsilat takibi, servis, yemek, kulüp ve etüt yönetimi. Özel okul, kolej ve kurs merkezleri için okul yönetim sistemi.",
    h1: "Özel Okul ve Kolej Yazılımı",
    shortLabel: "Özel okul yazılımı",
    summary: "Özel okul ve kolejler için: veli bilgilendirme, taksit ve tahsilat, servis, yemek, kulüp ve etüt.",
    lead:
      "Özel okulun işi yalnızca dersle bitmez: veli sürekli bilgi bekler, ücretler taksitle tahsil edilir, servis, yemek, kulüp ve etüt de okulun sorumluluğundadır. OGTA özel okul yazılımı, akademik işleyişle birlikte bu hizmetleri de aynı sistemde yönetir.",
    screenshotKeys: ["principal-billing", "principal-life"],
    sections: [
      {
        title: "Özel okulun farklı ihtiyaçları",
        paragraphs: [
          "Özel okulda veli, ödediği ücretin karşılığını görmek ister; çocuğunun gününden haberdar olmayı bekler. Okul ise bir yandan eğitimi yürütürken bir yandan da tahsilatı, servisi ve yemek hizmetini yönetir.",
          "Bu işler için ayrı ayrı yazılım kullanmak aynı öğrenciyi her birine yeniden kaydetmek demektir. OGTA'da öğrenci bir kez kaydedilir; yoklaması, ödevi, taksit planı ve servis durağı aynı kayda bağlanır."
        ]
      },
      {
        title: "Taksit ve tahsilat takibi",
        paragraphs: [
          "Her öğrenci için ödeme planı oluşturulur ve taksitlere bölünür. Alınan ödemeler taksitlere işlenir; vadesi geçen taksitler ayrı bir listede görünür.",
          "Her ödeme için makbuz PDF olarak alınır. Veli kendi ödeme planını ve kalan taksitlerini uygulamadan görür; idareye sormasına gerek kalmaz."
        ]
      },
      {
        title: "Okul yaşamı: yemek, kulüp, etüt",
        paragraphs: [
          "Yemek menüsü sisteme girilir ve veli günün menüsünü uygulamada görür. Kulüpler tanımlanır, öğrenciler kulüplere kaydedilir.",
          "Etüt saatleri planlanır ve etüde katılım ayrıca işlenir. Bu bilgiler de öğrencinin profilinde ve velinin ekranında yer alır."
        ]
      },
      {
        title: "Kolejler ve kurs merkezleri",
        paragraphs: [
          "Sistem farklı büyüklükteki kurumlarda aynı biçimde çalışır: tek şubeli bir özel okul da, öğrenci sayısı yüksek bir kolej de aynı modülleri kullanır. Kurs ve etüt merkezleri sınıf, ders programı, yoklama ve veli bilgilendirme modüllerini kullanabilir.",
          "Okul personeline görev atanır, belirli bölümlerin yetkisi müdür yardımcısına ya da ilgili personele devredilir; böylece kalabalık kadrolarda da kim neye bakıyor belli olur."
        ]
      }
    ],
    highlights: [
      "Veli, çocuğunun gününü telefonundan görür",
      "Taksit planı, ödeme ve gecikme takibi",
      "Canlı konumlu servis takibi",
      "Yemek menüsü, kulüp ve etüt kayıtları",
      "Personel görevleri ve yetki devri"
    ],
    features: [
      { title: "Veli uygulaması", text: "Devamsızlık, ödev, not, ödeme ve servis velinin telefonunda." },
      { title: "Ödeme planı", text: "Öğrenci bazında plan ve taksitler; geciken ödemeler listelenir." },
      { title: "Makbuz", text: "Her ödeme için PDF makbuz hazır çıkar." },
      { title: "Servis takibi", text: "Güzergâh, durak ve canlı konum aynı sistemde." },
      { title: "Yemek, kulüp, etüt", text: "Okul yaşamına dair kayıtlar öğrenci profiline bağlı." },
      { title: "Kurumsal güvenlik", text: "Kurum verisi ayrı tutulur; erişim role göre sınırlanır." }
    ],
    faq: [
      {
        question: "Özel okul yazılımı kaç öğrenciden itibaren uygun?",
        answer:
          "Küçük okullardan büyük kolejlere kadar kullanılabilir. Lisans öğrenci sayısına göre belirlenir; paketlerin alt sınırı lisanslama sayfasında yer alır."
      },
      {
        question: "Online ödeme alınıyor mu?",
        answer:
          "OGTA ödeme planını, alınan ödemeleri ve gecikmeleri takip eder. Kartla online tahsilat yapmaz; ödemeyi okul alır ve sisteme işler."
      },
      {
        question: "Kurs ve etüt merkezleri kullanabilir mi?",
        answer: "Evet. Sınıf, ders programı, yoklama, veli bilgilendirme ve tahsilat modülleri kurs ve etüt merkezlerine de uyar."
      }
    ],
    related: ["/okul-yonetim-sistemi", "/veli-takip-sistemi", "/okul-servis-takip-sistemi", "/blog/okul-yazilimi-secerken-nelere-bakilir"]
  }
];

/** Bağlantı etiketleri: çözüm sayfaları kendi kısa adını kullanır; diğer adresler burada tanımlıdır. */
const EXTRA_LINK_LABELS: Record<string, string> = {
  "/blog/ogrenci-takip-sistemi-nedir": "Rehber: Öğrenci takip sistemi nedir?",
  "/blog/devamsizlik-takibi-nasil-yapilir": "Rehber: Devamsızlık takibi nasıl yapılır?",
  "/blog/okul-veli-iletisimi": "Rehber: Okul–veli iletişimi",
  "/blog/ders-programi-nasil-hazirlanir": "Rehber: Ders programı nasıl hazırlanır?",
  "/blog/okul-servisi-takibi": "Rehber: Okul servisi takibi",
  "/blog/okul-yazilimi-secerken-nelere-bakilir": "Rehber: Okul yazılımı seçerken nelere bakılır?"
};

function finalize(draft: PageDraft, all: PageDraft[]): SolutionPageConfig {
  const { screenshotKeys, related, ...rest } = draft;
  const cluster = KEYWORD_CLUSTERS[draft.slug];
  return {
    ...rest,
    keywords: keywordsToMeta(cluster ? cluster.keywords : [draft.h1.toLocaleLowerCase("tr")]),
    screenshots: (screenshotKeys ?? []).map((key) => SCREENSHOTS[key]),
    relatedLinks: related.map((href) => {
      const label = all.find((page) => page.path === href)?.shortLabel ?? EXTRA_LINK_LABELS[href];
      if (!label) throw new Error(`İlgili bağlantı için etiket yok: ${href}`);
      return { href, label };
    })
  };
}

export const solutionPages: SolutionPageConfig[] = solutionPageDrafts.map((draft) => finalize(draft, solutionPageDrafts));

export const solutionPagesByCategory = (Object.keys(SEO_CATEGORIES) as SeoCategory[]).map((key) => ({
  category: key,
  label: SEO_CATEGORIES[key],
  pages: solutionPages.filter((p) => p.category === key)
}));

export function solutionPageByPath(path: string) {
  return solutionPages.find((page) => page.path === path);
}

export function solutionPageBySlug(slug: string) {
  return solutionPages.find((page) => page.slug === slug);
}

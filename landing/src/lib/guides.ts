/**
 * Rehber (blog) yazıları. Her yazı okulların gerçekten sorduğu bir soruya cevap verir ve
 * ilgili çözüm sayfasına bağlanır. Yeni yazı eklemek için bu listeye bir kayıt eklemek yeterlidir:
 * sayfa, site haritası ve ön-oluşturma kendiliğinden güncellenir.
 */
export type GuideBlock = {
  heading: string;
  paragraphs: string[];
  /** Paragraflardan sonra gösterilen madde listesi. */
  list?: string[];
};

export type GuideArticle = {
  slug: string;
  path: string;
  title: string;
  metaDescription: string;
  h1: string;
  /** Liste kartında gösterilen kısa özet. */
  summary: string;
  lead: string;
  /** Yayın tarihi (YYYY-AA-GG). */
  published: string;
  readingMinutes: number;
  topic: string;
  sitemapPriority: number;
  blocks: GuideBlock[];
  /** Yazının sonunda önerilen çözüm sayfası. */
  cta: { href: string; label: string; text: string };
  related: string[];
};

export const guideArticles: GuideArticle[] = [
  {
    slug: "ogrenci-takip-sistemi-nedir",
    path: "/blog/ogrenci-takip-sistemi-nedir",
    sitemapPriority: 0.8,
    title: "Öğrenci Takip Sistemi Nedir, Okula Ne Kazandırır? | OGTA Rehber",
    metaDescription:
      "Öğrenci takip sistemi nedir, neleri takip eder, kimler kullanır? Devamsızlık, ödev ve not takibinin tek yerde toplanması okula ve veliye ne kazandırır, seçerken nelere bakılır.",
    h1: "Öğrenci takip sistemi nedir, okula ne kazandırır?",
    summary: "Öğrenci takibinin üç ayağı, kimin ne gördüğü ve bir sistemi seçerken sorulması gereken sorular.",
    lead:
      "Öğrenci takip sistemi, bir öğrencinin okuldaki durumunu tek yerden ve düzenli olarak izlemeyi sağlayan yazılımdır. Bu yazıda neyi takip ettiğini, kimin işine yaradığını ve seçerken nelere dikkat edilmesi gerektiğini anlatıyoruz.",
    published: "2026-12-10",
    readingMinutes: 5,
    topic: "Öğrenci takibi",
    blocks: [
      {
        heading: "Öğrenci takibi neyi kapsar?",
        paragraphs: [
          "\"Takip\" kelimesi geniş görünse de okulda üç soruya indirgenir: öğrenci derse geliyor mu, verilen işi yapıyor mu, öğrendiği ölçülebiliyor mu. Bunların karşılığı sırasıyla devamsızlık, ödev ve nottur.",
          "Bir öğrenci takip sistemi bu üç kaydı aynı öğrencinin profilinde toplar. Üstüne ders programı, öğretmen gözlemleri ve okulun sunduğu diğer hizmetler (servis, etüt, kulüp) eklenebilir."
        ]
      },
      {
        heading: "Sistem olmadan takip nasıl yapılıyor?",
        paragraphs: [
          "Çoğu okulda bilgi vardır, ama dağınıktır. Devamsızlık idaredeki defterde, ödev durumu dersin öğretmeninin aklında, notlar sınav kâğıtlarında ya da bir tabloda durur.",
          "Bu dağınıklığın iki sonucu olur. Birincisi, kimse öğrencinin bütün resmini göremez: devamsızlığı artan bir öğrencinin aynı dönemde ödevlerini de bıraktığını fark etmek için üç ayrı kişinin konuşması gerekir. İkincisi, veli her soru için ayrı birini arar."
        ]
      },
      {
        heading: "Kim ne görür?",
        paragraphs: ["İyi kurulmuş bir öğrenci takip sisteminde herkes aynı kaydın kendi payına düşen kısmını görür:"],
        list: [
          "Öğretmen, kendi sınıflarındaki öğrencilerin yoklamasını, ödevini ve notunu girer ve görür.",
          "Veli, yalnızca kendi çocuğunun devamsızlığını, ödevlerini ve notlarını görür.",
          "Öğrenci, bugünkü derslerini, bekleyen ödevlerini ve aldığı notları görür.",
          "Müdür ve idare, bütün öğrencilere ve sınıf bazlı özetlere ulaşır."
        ]
      },
      {
        heading: "Okula ne kazandırır?",
        paragraphs: [
          "En görünür kazanç zamandır: yoklama defterlerini toplamak, devamsızlık dökümü çıkarmak ve velileri tek tek aramak ortadan kalkar.",
          "Daha önemli olan ise erken fark etmektir. Devamsızlık, ödev ve not aynı sayfada durduğunda bir öğrencinin gidişatındaki değişiklik haftalar önce görünür ve veliyle konuşmak için dönem sonunu beklemek gerekmez.",
          "Veli tarafında kazanç güvendir. Çocuğunun okulda olduğunu, ödevini teslim ettiğini ve sınavdan kaç aldığını sormadan öğrenen veli, okulu aramak için bir neden aramaz."
        ]
      },
      {
        heading: "Seçerken sorulması gereken sorular",
        paragraphs: ["Bir öğrenci takip sistemini değerlendirirken şu soruların cevabını isteyin:"],
        list: [
          "Öğretmen bilgiyi nerede giriyor? Derste telefondan birkaç dokunuşla mı, yoksa gün sonunda bilgisayar başında mı?",
          "Veli bilgiyi ne zaman görüyor? Kayıt girildiği anda mı, yoksa biri onayladıktan sonra mı?",
          "Veli yalnızca kendi çocuğunu mu görüyor? Yetkiler nasıl ayrılıyor?",
          "Mevcut öğrenci listeniz nasıl aktarılıyor? Elle mi girilecek, dosyadan mı alınacak?",
          "Veliler için ayrı ücret var mı?"
        ]
      },
      {
        heading: "Resmî kayıtlarla ilişkisi",
        paragraphs: [
          "Öğrenci takip sistemi, e-Okul gibi resmî kayıt sistemlerinin yerine geçmez. Resmî işlemler oradan yürümeye devam eder; okulun kendi takip sistemi ise günlük işleyişi ve veliyle iletişimi yönetir. İkisinin amacı farklıdır ve birlikte kullanılırlar."
        ]
      }
    ],
    cta: {
      href: "/ogrenci-takip-sistemi",
      label: "OGTA öğrenci takip sistemi",
      text: "OGTA'da devamsızlık, ödev ve notun tek öğrenci profilinde nasıl birleştiğini inceleyin."
    },
    related: ["/blog/devamsizlik-takibi-nasil-yapilir", "/blog/okul-veli-iletisimi", "/blog/okul-yazilimi-secerken-nelere-bakilir"]
  },
  {
    slug: "devamsizlik-takibi-nasil-yapilir",
    path: "/blog/devamsizlik-takibi-nasil-yapilir",
    sitemapPriority: 0.8,
    title: "Okulda Devamsızlık Takibi Nasıl Yapılır? | OGTA Rehber",
    metaDescription:
      "Okulda devamsızlık takibi nasıl yapılır? Günlük yerine ders bazlı yoklama, veliye aynı gün haber verme ve devamsızlık dökümünü elle hazırlamadan çıkarma için uygulanabilir bir düzen.",
    h1: "Okulda devamsızlık takibi nasıl yapılır?",
    summary: "Ders bazlı yoklama, aynı gün veli bilgilendirme ve elle hazırlanmayan devamsızlık dökümü.",
    lead:
      "Devamsızlık takibi kâğıt üzerinde basit görünür: kim gelmedi, yazılır. Zor olan, bu kaydın zamanında doğru kişilere ulaşmasıdır. Bu yazıda okulun kendi içinde işleyen bir devamsızlık takibi düzenini adım adım anlatıyoruz.",
    published: "2026-12-10",
    readingMinutes: 5,
    topic: "Yoklama",
    blocks: [
      {
        heading: "Kâğıt yoklamanın üç sorunu",
        paragraphs: [
          "Birincisi gecikmedir. Defter gün sonunda toplanır; sabah okula gelmeyen öğrencinin velisi bunu en erken öğleden sonra, çoğu zaman ertesi gün öğrenir.",
          "İkincisi ayrıntı kaybıdır. Günlük yoklama, öğrencinin bütün gün mü yoksa yalnızca belli derslerde mi olmadığını göstermez.",
          "Üçüncüsü dökümdür. Dönem sonunda bir öğrencinin kaç gün gelmediğini bulmak için defterler baştan sona sayılır."
        ]
      },
      {
        heading: "1. Yoklamayı ders bazında alın",
        paragraphs: [
          "Yoklama her dersin başında, o dersin öğretmeni tarafından alındığında iki şey kazanılır: öğrencinin gün içinde okuldan ayrılması görünür hale gelir ve belirli bir derse düzenli olarak girmeyen öğrenci fark edilir.",
          "Bunun öğretmene yük olmaması için yoklamanın kısa sürmesi gerekir. Öğretmenin sınıf listesini araması, ders seçmesi gerekmemeli; o saatteki ders hazır gelmelidir."
        ]
      },
      {
        heading: "2. \"Gelmedi\" ile yetinmeyin",
        paragraphs: [
          "Geç kalan ile hiç gelmeyen, izinli olan ile izinsiz olan aynı şey değildir. En az dört durumu ayrı tutun: geldi, gelmedi, geç kaldı, izinli. Sonradan bakıldığında bir öğrencinin sorununun devamsızlık mı yoksa sürekli geç kalmak mı olduğu ancak böyle anlaşılır."
        ]
      },
      {
        heading: "3. Veliye aynı gün haber verin",
        paragraphs: [
          "Devamsızlık takibinin en değerli kısmı budur. Veli, çocuğunun okula ulaşmadığını ilk ders bittiğinde öğrenmelidir, akşam değil.",
          "Bunu telefonla yapmak idarenin sabahını alır. Kayıt dijital tutulduğunda bildirim kendiliğinden gider ve idare yalnızca gerçekten konuşulması gereken durumlar için arar."
        ]
      },
      {
        heading: "4. Tabloya düzenli bakın",
        paragraphs: [
          "Tek bir devamsızlık bir şey söylemez; örüntü söyler. Haftada bir, devamsızlığı artan öğrencilere ve belirli günlerde ya da derslerde yoğunlaşan devamsızlığa bakın.",
          "Bu bakış bir dökümün elle hazırlanmasını gerektiriyorsa yapılmaz. Sınıf ve öğrenci bazında özetin hazır gelmesi bu yüzden önemlidir."
        ]
      },
      {
        heading: "5. Düzeltmeleri kayıt altında tutun",
        paragraphs: [
          "Yoklama yanlış girilebilir; öğrenci sonradan gelebilir ya da izin belgesi ertesi gün ulaşabilir. Düzeltme yapılabilmeli, ama kimin ne zaman değiştirdiği belli olmalıdır. Aksi halde kayda güven kalmaz."
        ]
      },
      {
        heading: "Resmî devamsızlık kaydı",
        paragraphs: [
          "Resmî devamsızlık kayıtları e-Okul üzerinden tutulur ve devamsızlığa ilişkin kurallar ilgili yönetmeliklerle belirlenir. Burada anlatılan düzen bunun yerine geçmez; okulun gün içindeki işleyişini ve veliyle iletişimini düzenler. Güncel kurallar için Millî Eğitim Bakanlığı'nın yayımladığı mevzuata bakılmalıdır."
        ]
      }
    ],
    cta: {
      href: "/yoklama-sistemi",
      label: "OGTA yoklama ve devamsızlık takibi",
      text: "OGTA'da öğretmenin derste aldığı yoklamanın müdüre ve veliye nasıl ulaştığını inceleyin."
    },
    related: ["/blog/ogrenci-takip-sistemi-nedir", "/blog/okul-veli-iletisimi", "/blog/e-okul-ile-okul-yazilimi-farki"]
  },
  {
    slug: "okul-veli-iletisimi",
    path: "/blog/okul-veli-iletisimi",
    sitemapPriority: 0.78,
    title: "Okul–Veli İletişimi: Mesaj Grupları Yerine Ne? | OGTA Rehber",
    metaDescription:
      "Sınıf mesaj gruplarının okul–veli iletişiminde yarattığı sorunlar ve yerine kurulabilecek düzen: hedefli duyuru, kişiye özel bildirim ve velinin bilgiye kendi ulaşması.",
    h1: "Okul–veli iletişimi: mesaj grupları yerine ne kullanılmalı?",
    summary: "Mesaj gruplarının sorunları ve yerine kurulabilecek üç katmanlı iletişim düzeni.",
    lead:
      "Sınıf mesaj grupları kurması kolay olduğu için yaygınlaştı, ama okul–veli iletişiminin taşıması gereken yükü taşımıyor. Bu yazıda sorunun nerede olduğunu ve yerine nasıl bir düzen kurulabileceğini anlatıyoruz.",
    published: "2026-12-10",
    readingMinutes: 4,
    topic: "Veli iletişimi",
    blocks: [
      {
        heading: "Mesaj gruplarında ne ters gidiyor?",
        paragraphs: ["Sorun araçta değil, aracın bu iş için tasarlanmamış olmasında:"],
        list: [
          "Önemli duyuru sohbetin arasında kaybolur. Veli toplantısının saati, onlarca \"teşekkürler\" mesajının üstünde kalır.",
          "Kişiye özel bilgi paylaşılamaz. Bir öğrencinin devamsızlığı ya da notu gruba yazılamaz, bu yüzden ayrıca aranır.",
          "Herkes herkesin telefon numarasını görür; öğretmenin kişisel numarası velilere açılır.",
          "Mesai dışında da mesaj gelir ve öğretmenden anında cevap beklenir.",
          "Kimin okuduğu, kimin kaçırdığı bilinmez."
        ]
      },
      {
        heading: "İletişimi üç katmana ayırın",
        paragraphs: [
          "Okulun veliye söylediği şeyler aynı türden değildir; hepsini aynı kanala koymak karışıklığın kaynağıdır. Üç katman düşünün.",
          "Herkese giden duyurular: toplantı, tatil, etkinlik. Tek yönlüdür, cevap gerektirmez ve yalnızca ilgili gruba gitmelidir; 5. sınıf gezisinin duyurusu 8. sınıf velisine gitmemelidir.",
          "Kişiye özel bildirimler: çocuğunuz bugün derse girmedi, ödevi notlandı, taksit vadesi yaklaştı. Bunlar yalnızca ilgili veliye gider ve bir kaydın sonucu olarak kendiliğinden oluşmalıdır.",
          "Velinin kendi baktığı bilgiler: ders programı, yemek menüsü, geçmiş notlar. Bunlar için mesaj atmaya gerek yoktur; veli istediğinde açıp bakabilmelidir."
        ]
      },
      {
        heading: "Duyuruyu doğru kişiye göndermek",
        paragraphs: [
          "Hedefli duyuru, gereksiz mesajı azaltmanın en etkili yoludur. Veli yalnızca kendisini ilgilendiren duyuruları aldığında, gelen bildirimi ciddiye alır.",
          "Sık tekrarlanan duyuruları şablon olarak saklamak da işe yarar: veli toplantısı, sınav takvimi, ödeme hatırlatması her seferinde baştan yazılmaz ve dili tutarlı kalır."
        ]
      },
      {
        heading: "Geçişte dikkat edilecekler",
        paragraphs: [
          "Yeni düzene geçerken velilere neyin nereden geleceğini açıkça söyleyin ve mevcut grupları bir tarih vererek kapatın. İki kanal yan yana yaşarsa veli alışkanlıkla eskisini kullanmaya devam eder.",
          "Öğretmenlerle de sınırı netleştirin: duyurular ve bildirimler sistemden gider, öğretmenin kişisel telefonu iletişim kanalı değildir."
        ]
      }
    ],
    cta: {
      href: "/veli-takip-sistemi",
      label: "OGTA veli takip sistemi",
      text: "OGTA'da velinin çocuğuyla ilgili bilgiyi telefonundan nasıl takip ettiğini inceleyin."
    },
    related: ["/blog/devamsizlik-takibi-nasil-yapilir", "/blog/okul-servisi-takibi", "/blog/ogrenci-takip-sistemi-nedir"]
  },
  {
    slug: "ders-programi-nasil-hazirlanir",
    path: "/blog/ders-programi-nasil-hazirlanir",
    sitemapPriority: 0.78,
    title: "Okul Ders Programı Nasıl Hazırlanır? Adım Adım | OGTA Rehber",
    metaDescription:
      "Okul ders programı nasıl hazırlanır? Girdilerin toplanması, kısıtların belirlenmesi, çakışmaların giderilmesi ve programın yayınlanması için adım adım yöntem.",
    h1: "Okul ders programı nasıl hazırlanır?",
    summary: "Girdileri toplamaktan yayınlamaya, çakışmasız bir ders programı için adım adım yöntem.",
    lead:
      "Ders programı hazırlamak dönem başının en çok zaman alan işlerinden biridir. İşi uzatan şey yerleştirmenin kendisi değil, eksik girdilerle başlamak ve çakışmaları geç fark etmektir. Bu yazıda sırayı anlatıyoruz.",
    published: "2026-12-10",
    readingMinutes: 5,
    topic: "Ders programı",
    blocks: [
      {
        heading: "1. Önce girdileri tamamlayın",
        paragraphs: ["Yerleştirmeye başlamadan önce üç bilginin eksiksiz olması gerekir:"],
        list: [
          "Her sınıfın hangi dersten haftada kaç saat alacağı.",
          "Her dersi hangi öğretmenin vereceği.",
          "Her öğretmenin hangi gün ve saatlerde müsait olduğu."
        ]
      },
      {
        heading: "2. Kesin kısıtları ve tercihleri ayırın",
        paragraphs: [
          "Kesin kısıtlar ihlal edilemez: bir öğretmen aynı saatte iki sınıfta olamaz, bir sınıf aynı saatte iki ders alamaz, öğretmen müsait olmadığı saate yerleştirilemez.",
          "Tercihler ise iyi olur ama zorunlu değildir: aynı dersin aynı güne iki kez gelmemesi, ağır derslerin sabah saatlerine konması, bir öğretmenin gün içinde uzun boşluğunun olmaması.",
          "Bu ikisini baştan ayırmak önemlidir. Her şeyi kesin kısıt sayarsanız program çıkmaz; hiçbirini yazmazsanız programı sonradan defalarca düzeltirsiniz."
        ]
      },
      {
        heading: "3. En zor yerleşenden başlayın",
        paragraphs: [
          "Önce seçeneği en az olan dersleri yerleştirin: haftada yalnızca iki gün gelen yarı zamanlı öğretmenin dersleri, tek bir laboratuvarı ya da spor salonunu kullanan dersler.",
          "Esnek olanları sona bırakın. Tersini yaparsanız en zor dersler için uygun saat kalmaz ve baştan başlamak zorunda kalırsınız."
        ]
      },
      {
        heading: "4. Çakışmaları sistemli kontrol edin",
        paragraphs: [
          "Tabloya gözle bakarak çakışma bulmak güvenilir değildir; özellikle bir dersi kaydırdıktan sonra başka bir yerde oluşan çakışma kolayca gözden kaçar.",
          "Programı iki açıdan kontrol edin: her öğretmenin haftasına tek tek bakın, sonra her sınıfın haftasına. Yazılım kullanıyorsanız bu denetimi yayınlamadan önce kendisi yapmalı ve çakışan dersleri liste halinde göstermelidir."
        ]
      },
      {
        heading: "5. Yayınlayın ve tek sürüm bırakın",
        paragraphs: [
          "Programın en sık karşılaşılan sorunu hazırlanması değil, eski sürümlerin ortada kalmasıdır. Öğretmenler odasındaki çıktı, velilere gönderilen dosya ve panodaki kâğıt farklı sürümler olabilir.",
          "Programın tek bir yerde durması ve herkesin oradan bakması bu sorunu çözer. Değişiklik yapıldığında herkes aynı anda güncel olanı görür."
        ]
      },
      {
        heading: "6. Değişikliklere hazırlıklı olun",
        paragraphs: [
          "Dönem içinde öğretmen değişir, sınıf bölünür, bir derslik kullanılamaz hale gelir. Hangi değişikliğin ne zaman yapıldığını kaydetmek, sonradan \"bu ders neden buraya alındı\" sorusuna cevap verebilmenizi sağlar.",
          "Bir sonraki dönem için sıfırdan başlamak yerine mevcut programı kopyalayıp üzerinde çalışmak da ciddi zaman kazandırır."
        ]
      }
    ],
    cta: {
      href: "/ders-programi-yazilimi",
      label: "OGTA ders programı yazılımı",
      text: "OGTA'nın programı girdilere göre nasıl oluşturduğunu ve çakışmaları nasıl gösterdiğini inceleyin."
    },
    related: ["/blog/devamsizlik-takibi-nasil-yapilir", "/blog/okul-yazilimi-secerken-nelere-bakilir", "/blog/ogrenci-takip-sistemi-nedir"]
  },
  {
    slug: "okul-servisi-takibi",
    path: "/blog/okul-servisi-takibi",
    sitemapPriority: 0.76,
    title: "Okul Servisi Takibi Nasıl Çalışır? | OGTA Rehber",
    metaDescription:
      "Okul servisi takibi nasıl çalışır? Araca takılan cihaz ile telefon tabanlı takip arasındaki fark, velinin gördükleri, şoförün gizliliği ve okulun dikkat etmesi gerekenler.",
    h1: "Okul servisi takibi: veli servisin nerede olduğunu nasıl görür?",
    summary: "Cihazlı ve telefon tabanlı takip arasındaki fark, velinin gördükleri ve şoför gizliliği.",
    lead:
      "\"Servis nerede?\" sorusu okulun sabah ve akşam en çok duyduğu sorudur. Servis takibi bu sorunun cevabını velinin telefonuna taşır. Bu yazıda nasıl çalıştığını ve kurarken nelere dikkat edilmesi gerektiğini anlatıyoruz.",
    published: "2026-12-10",
    readingMinutes: 4,
    topic: "Servis",
    blocks: [
      {
        heading: "İki yöntem: araca cihaz ya da şoförün telefonu",
        paragraphs: [
          "Birinci yöntemde araca bir takip cihazı takılır. Cihaz sürekli konum gönderir; kurulum ve çoğu zaman aylık hat ücreti gerektirir. Araç değiştiğinde cihazın da taşınması gerekir.",
          "İkinci yöntemde konum, şoförün telefonundaki uygulamadan paylaşılır. Donanım gerekmez ve araç değişse de düzen bozulmaz. Karşılığında şoförün seferi uygulamadan başlatması gerekir; telefonun şarjı ve internet bağlantısı önem kazanır."
        ]
      },
      {
        heading: "Veli ne görmeli?",
        paragraphs: ["Veli açısından işe yarayan bilgi kısadır:"],
        list: [
          "Servis yola çıktı mı?",
          "Şu anda nerede?",
          "Çocuğum servise bindi mi, indi mi?",
          "Gecikme varsa haberim olacak mı?"
        ]
      },
      {
        heading: "Veli neyi görmemeli?",
        paragraphs: [
          "Veli yalnızca kendi çocuğunun servisini görmelidir. Diğer güzergâhlar, diğer öğrencilerin durakları ve ev adresleri veliye açık olmamalıdır.",
          "Durak bilgisi öğrencinin evini gösterdiği için hassas veridir; kimin görebildiği baştan net olmalıdır."
        ]
      },
      {
        heading: "Şoförün gizliliği",
        paragraphs: [
          "Telefon tabanlı takipte konumun yalnızca sefer sırasında paylaşılması gerekir. Şoför seferi başlattığında paylaşım açılmalı, bitirdiğinde kapanmalıdır.",
          "Bunu şoföre açıkça anlatmak, sistemin benimsenmesi için de önemlidir: izlenen şey şoförün kendisi değil, seferdir."
        ]
      },
      {
        heading: "Okul tarafında düzen",
        paragraphs: [
          "Servis takibi yalnızca canlı haritadan ibaret değildir. Güzergâhların ve durakların tanımlı olması, hangi öğrencinin hangi durakta bindiğinin kayıtlı olması ve tamamlanan seferlerin geçmişinin tutulması gerekir.",
          "Bir veli \"dün servis kaçta geldi\" diye sorduğunda cevabın kayıtta durması, hem okulu hem servis işletmecisini korur."
        ]
      }
    ],
    cta: {
      href: "/okul-servis-takip-sistemi",
      label: "OGTA okul servis takip sistemi",
      text: "OGTA'da şoförün seferi telefondan nasıl başlattığını ve velinin servisi haritada nasıl izlediğini inceleyin."
    },
    related: ["/blog/okul-veli-iletisimi", "/blog/okul-yazilimi-secerken-nelere-bakilir", "/blog/ogrenci-takip-sistemi-nedir"]
  },
  {
    slug: "e-okul-ile-okul-yazilimi-farki",
    path: "/blog/e-okul-ile-okul-yazilimi-farki",
    sitemapPriority: 0.78,
    title: "e-Okul ile Okul Yazılımı Arasındaki Fark Nedir? | OGTA Rehber",
    metaDescription:
      "e-Okul varken okul yazılımına neden ihtiyaç duyulur? Resmî kayıt sistemi ile okulun kendi yönetim yazılımı arasındaki fark, hangisinin ne işe yaradığı ve birlikte nasıl kullanıldıkları.",
    h1: "e-Okul ile okul yazılımı arasındaki fark nedir?",
    summary: "Resmî kayıt sistemi ile okulun kendi yönetim yazılımı: hangisi ne işe yarar, neden ikisi birden.",
    lead:
      "Okul yazılımı araştıran kurumların ilk sorusu çoğu zaman aynıdır: e-Okul zaten var, ayrıca bir yazılıma neden ihtiyacımız olsun? Kısa cevap, ikisinin farklı işler için yapılmış olmasıdır.",
    published: "2026-12-10",
    readingMinutes: 4,
    topic: "Okul yazılımı",
    blocks: [
      {
        heading: "e-Okul ne işe yarar?",
        paragraphs: [
          "e-Okul, Millî Eğitim Bakanlığı'nın okullar için işlettiği resmî kayıt sistemidir. Öğrencinin kaydı, resmî notları ve resmî devamsızlık bilgisi gibi kayıtlar burada tutulur; veliler de kendilerine açılan bilgileri Bakanlığın sunduğu veli bilgilendirme ekranlarından görebilir.",
          "Amacı, bütün okullarda aynı biçimde tutulan resmî kaydı oluşturmaktır. Bu kayıt zorunludur ve hiçbir okul yazılımı onun yerine geçmez."
        ]
      },
      {
        heading: "Okul yazılımı ne işe yarar?",
        paragraphs: [
          "Okul yazılımı, okulun kendi günlük işleyişini yönetir. Resmî kayıt sisteminin kapsamadığı ya da o hızda kapsamadığı işler buradadır:"
        ],
        list: [
          "Ders bazında, ders sırasında alınan yoklama ve veliye o anda giden bildirim.",
          "Ödev verme, teslim alma, puanlama ve geri bildirim.",
          "Okulun kendi ders programının hazırlanması ve herkese duyurulması.",
          "Sınıfa ya da gruba özel duyurular.",
          "Taksit ve tahsilat takibi.",
          "Servis, yemek menüsü, kulüp ve etüt gibi okulun sunduğu hizmetler.",
          "Personel görevleri ve okul içi koordinasyon."
        ]
      },
      {
        heading: "Aradaki temel fark",
        paragraphs: [
          "e-Okul sonucu kaydeder; okul yazılımı süreci yönetir. Dönem sonu notu resmî kayda girer, ama o nota giden haftalık ödevler, küçük sınavlar ve öğretmenin geri bildirimi okulun kendi sisteminde yaşar.",
          "Bir fark da hızdır. Okul yazılımında öğretmenin derste girdiği bilgi veliye dakikalar içinde ulaşır; bu, velinin gününü etkileyen bilgidir."
        ]
      },
      {
        heading: "İkisi birlikte nasıl kullanılır?",
        paragraphs: [
          "Resmî işlemler e-Okul'dan yürümeye devam eder. Okul yazılımı günlük işleyiş ve veli iletişimi için kullanılır.",
          "Bir yazılımı değerlendirirken e-Okul ile veri alışverişi yapıp yapmadığını açıkça sorun. Bazı bilgilerin iki yere ayrı ayrı girilmesi gerekebilir; bunu baştan bilmek, iş yükünü doğru planlamanızı sağlar. OGTA, e-Okul ile otomatik veri alışverişi yapmaz."
        ]
      },
      {
        heading: "Hangi okulun ihtiyacı var?",
        paragraphs: [
          "Velisine düzenli bilgi vermek isteyen, tahsilat ve servis gibi hizmetleri kendisi yöneten kurumların, özellikle özel okulların ve kolejlerin, bir okul yazılımına ihtiyacı belirgindir. Kurs ve etüt merkezleri için ise okul yazılımı çoğu zaman tek kayıt sistemidir."
        ]
      }
    ],
    cta: {
      href: "/okul-yonetim-sistemi",
      label: "OGTA okul yönetim sistemi",
      text: "OGTA'nın okulun günlük işleyişinde hangi işleri üstlendiğini inceleyin."
    },
    related: ["/blog/okul-yazilimi-secerken-nelere-bakilir", "/blog/devamsizlik-takibi-nasil-yapilir", "/blog/ogrenci-takip-sistemi-nedir"]
  },
  {
    slug: "okul-yazilimi-secerken-nelere-bakilir",
    path: "/blog/okul-yazilimi-secerken-nelere-bakilir",
    sitemapPriority: 0.8,
    title: "Okul Yazılımı Seçerken Nelere Bakılır? 8 Soru | OGTA Rehber",
    metaDescription:
      "Okul yazılımı seçerken nelere dikkat edilmeli? Öğretmenin kullanım kolaylığı, veli deneyimi, veri güvenliği, geçiş süreci ve fiyatlandırma için demo görüşmesinde sorulacak 8 soru.",
    h1: "Okul yazılımı seçerken nelere bakılır?",
    summary: "Demo görüşmesinde sorulması gereken sekiz soru: kullanım, veli deneyimi, güvenlik, geçiş ve fiyat.",
    lead:
      "Okul yazılımlarının özellik listeleri birbirine benzer; farkı günlük kullanım belirler. Bu yazıda bir okul yönetim sistemini değerlendirirken demo görüşmesinde sorulması gereken sekiz soruyu topladık.",
    published: "2026-12-10",
    readingMinutes: 6,
    topic: "Okul yazılımı",
    blocks: [
      {
        heading: "1. Öğretmen yoklamayı kaç adımda alıyor?",
        paragraphs: [
          "Bir okul yazılımının başarısını öğretmenler belirler. Sistem öğretmene yük getiriyorsa kullanılmaz ve içindeki veri eksik kalır.",
          "Demoda özellik listesini değil, en sık yapılan işi isteyin: öğretmen telefonu eline aldığı andan yoklamayı kaydettiği ana kadar kaç dokunuş geçiyor, sınıfı ve dersi kendisi mi arıyor?"
        ]
      },
      {
        heading: "2. Veli neyi, ne zaman görüyor?",
        paragraphs: [
          "Veli ekranını kendiniz açıp bakın. Devamsızlık, ödev ve not ne kadar sürede yansıyor? Veli yalnızca kendi çocuğunu mu görüyor? Birden fazla çocuğu olan veli tek hesapla mı giriyor?",
          "Veliler için ayrı ücret olup olmadığını da sorun; bazı ürünlerde veli uygulaması ayrıca fiyatlandırılır."
        ]
      },
      {
        heading: "3. İhtiyacınız olan modüller aynı sistemde mi?",
        paragraphs: [
          "Yoklama bir yerde, tahsilat başka yerde, servis üçüncü bir uygulamadaysa aynı öğrenciyi üç kez kaydedersiniz ve veliye üç ayrı uygulama indirtirsiniz.",
          "Bugün kullanmayacağınız modüller için ödeme yapmak da gerekmez; ihtiyaç listenizi önceden yazın ve hangisinin hangi pakette olduğunu sorun."
        ]
      },
      {
        heading: "4. Veriniz nasıl korunuyor?",
        paragraphs: ["Öğrenci verisi kişisel veridir ve bir kısmı hassastır. Şunları sorun:"],
        list: [
          "Kurumunuzun verisi diğer kurumlardan nasıl ayrılıyor?",
          "Kim neyi görebiliyor; yetkiler role göre mi?",
          "Hassas işlemler (not değişikliği, kayıt silme) kayıt altına alınıyor mu?",
          "Kişisel verilerin işlenmesine ilişkin aydınlatma metni ve sözleşme hazır mı?",
          "Sözleşme bittiğinde verinizi geri alabiliyor musunuz?"
        ]
      },
      {
        heading: "5. Geçiş nasıl olacak?",
        paragraphs: [
          "Mevcut öğrenci ve veli listeniz nasıl aktarılacak? Dosyadan toplu aktarım var mı, hatalı satırlar gösteriliyor mu, yanlış bir aktarım geri alınabiliyor mu?",
          "Geçişi dönem ortasında yapacaksanız, öğretmenlerin ne kadar sürede alışacağını ve ilk haftalarda kimden destek alacağınızı da konuşun."
        ]
      },
      {
        heading: "6. Telefonda gerçekten çalışıyor mu?",
        paragraphs: [
          "Öğretmen ve veli sistemi büyük ölçüde telefondan kullanır. Demoyu yalnızca büyük ekranda izlemeyin; kendi telefonunuzda öğretmen ve veli hesabıyla deneyin."
        ]
      },
      {
        heading: "7. Fiyat neye göre belirleniyor?",
        paragraphs: [
          "Öğrenci başına mı, kullanıcı başına mı, modül başına mı? Kurulum, eğitim ve destek için ayrı ücret var mı? Alt sipariş sınırı var mı?",
          "Yıllık toplam maliyeti kendi öğrenci sayınızla hesaplatın; liste fiyatı yanıltıcı olabilir."
        ]
      },
      {
        heading: "8. Sorun olduğunda kime ulaşacaksınız?",
        paragraphs: [
          "Destek kanalını ve dönüş süresini sorun. Bir öğretmen sabah yoklama alamadığında cevap ertesi gün gelirse sistem o gün kullanılmamış olur."
        ]
      },
      {
        heading: "Kısa bir kontrol listesi",
        paragraphs: ["Demo görüşmesinden çıkarken şu sorulara cevabınız olmalı:"],
        list: [
          "Öğretmen ve veli ekranını kendi telefonumda denedim.",
          "İhtiyacım olan modüllerin hangi pakette olduğunu biliyorum.",
          "Yıllık toplam maliyeti kendi öğrenci sayımla gördüm.",
          "Mevcut verimin nasıl aktarılacağını biliyorum.",
          "Verimin nasıl korunduğunu ve sözleşme sonunda ne olacağını sordum."
        ]
      }
    ],
    cta: {
      href: "/iletisim",
      label: "OGTA demosu isteyin",
      text: "Bu soruların hepsini OGTA için de sorabilirsiniz. Demo talebinizi iletişim formundan iletin."
    },
    related: ["/blog/e-okul-ile-okul-yazilimi-farki", "/blog/ogrenci-takip-sistemi-nedir", "/blog/okul-veli-iletisimi"]
  }
];

export function guideByPath(path: string) {
  return guideArticles.find((article) => article.path === path);
}

export function formatGuideDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  const months = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  return `${day} ${months[month - 1]} ${year}`;
}

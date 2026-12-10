/** Anahtar kelime kümeleri — meta, içerik ve iç link stratejisi için merkezi kaynak */

export const SEO_CATEGORIES = {
  yonetim: "Okul yönetimi",
  takip: "Takip sistemleri",
  modul: "Modüller",
  kurum: "Kurum tipleri"
} as const;

export type SeoCategory = keyof typeof SEO_CATEGORIES;

/** Tüm hedef anahtar kelimeler (global meta keywords) */
export const ALL_TARGET_KEYWORDS = [
  // Çekirdek — okul yazılımı ailesi
  "okul yazılımı",
  "okul yazilimi",
  "okul yönetim yazılımı",
  "okul yönetim sistemi",
  "okul yönetim programı",
  "okul yönetim platformu",
  "okul yönetim",
  "okul sistemi",
  "okul bilgi sistemi",
  "okul bilgi yönetim sistemi",
  "okul otomasyon sistemi",
  "okul otomasyon yazılımı",
  "eğitim kurumu yazılımı",
  "eğitim kurumu yönetim sistemi",
  "eğitim yönetim sistemi",
  "eğitim yazılımı",
  // Takip
  "okul takip",
  "okul takip sistemi",
  "okul takip yazılımı",
  "okul takip programı",
  "öğrenci takip",
  "öğrenci takip sistemi",
  "öğrenci takip yazılımı",
  "öğrenci takip programı",
  "devamsızlık takip sistemi",
  "devamsızlık takibi",
  "veli takip sistemi",
  "veli takip yazılımı",
  "veli paneli",
  "veli bilgilendirme sistemi",
  // Modüller
  "yoklama sistemi",
  "yoklama yazılımı",
  "akıllı yoklama sistemi",
  "ders programı yazılımı",
  "ders programı oluşturma programı",
  "rehberlik yazılımı",
  "rehberlik sistemi",
  "rehberlik modülü",
  "öğrenci gözlem sistemi",
  "okul duyuru sistemi",
  // Kurum tipleri
  "özel okul yazılımı",
  "özel okul yönetim sistemi",
  "kolej yönetim sistemi",
  "kolej yazılımı",
  "kurs merkezi yazılımı",
  "etüt merkezi yazılımı",
  "okul servis takip sistemi",
  "servis takip sistemi",
  // Marka & AI
  "ogta",
  "ogta.ai",
  "ogtasis",
  "okul ai yazılımı",
  "yapay zeka okul yazılımı"
] as const;

export const KEYWORD_CLUSTERS: Record<string, { category: SeoCategory; keywords: string[]; primary: string }> = {
  "okul-yonetim-sistemi": {
    category: "yonetim",
    primary: "okul yönetim sistemi",
    keywords: [
      "okul yönetim sistemi",
      "okul yazılımı",
      "okul yönetim yazılımı",
      "okul otomasyon sistemi",
      "okul otomasyon yazılımı",
      "okul yönetim programı",
      "okul bilgi yönetim sistemi"
    ]
  },
  "ogrenci-takip-sistemi": {
    category: "takip",
    primary: "öğrenci takip sistemi",
    keywords: ["öğrenci takip sistemi", "öğrenci takip", "öğrenci takip yazılımı", "öğrenci takip programı", "öğrenci izleme sistemi"]
  },
  "okul-takip-sistemi": {
    category: "takip",
    primary: "okul takip sistemi",
    keywords: ["okul takip sistemi", "okul takip", "okul takip yazılımı", "okul takip programı", "kurum takip sistemi"]
  },
  "veli-takip-sistemi": {
    category: "takip",
    primary: "veli takip sistemi",
    keywords: ["veli takip sistemi", "veli bilgilendirme sistemi", "veli uygulaması", "veli paneli", "okul veli uygulaması"]
  },
  "yoklama-sistemi": {
    category: "modul",
    primary: "yoklama sistemi",
    keywords: [
      "yoklama sistemi",
      "devamsızlık takip sistemi",
      "devamsızlık takibi",
      "yoklama yazılımı",
      "dijital yoklama",
      "online yoklama",
      "okul yoklama programı"
    ]
  },
  "ders-programi-yazilimi": {
    category: "modul",
    primary: "ders programı yazılımı",
    keywords: ["ders programı yazılımı", "ders programı hazırlama", "ders programı oluşturma", "okul ders programı", "otomatik ders programı"]
  },
  "okul-servis-takip-sistemi": {
    category: "modul",
    primary: "okul servis takip sistemi",
    keywords: ["okul servis takip sistemi", "servis takip sistemi", "okul servisi takip", "öğrenci servis takip", "servis takip uygulaması"]
  },
  "rehberlik-yazilimi": {
    category: "modul",
    primary: "rehberlik yazılımı",
    keywords: ["rehberlik yazılımı", "rehberlik sistemi", "rehberlik servisi yazılımı", "öğrenci gözlem sistemi", "öğrenci rehberlik takibi"]
  },
  "ozel-okul-yazilimi": {
    category: "kurum",
    primary: "özel okul yazılımı",
    keywords: [
      "özel okul yazılımı",
      "kolej yazılımı",
      "kolej yönetim sistemi",
      "özel okul yönetim sistemi",
      "eğitim kurumu yazılımı",
      "kurs merkezi yazılımı",
      "özel okul tahsilat takibi"
    ]
  }
};

export function keywordsToMeta(keywords: string[]) {
  return keywords.join(", ");
}

export function globalKeywordsMeta() {
  return keywordsToMeta([...ALL_TARGET_KEYWORDS]);
}

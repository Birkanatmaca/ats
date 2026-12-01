import data from "./legal.json";

export type LegalSection = { heading: string; paragraphs?: string[]; items?: string[] };
export type LegalPageContent = {
  path: string;
  navLabel: string;
  title: string;
  description: string;
  intro: string;
  sections: LegalSection[];
};

/** Yasal ve mağaza (App Store / Google Play) sayfalarının içeriği: tek kaynak legal.json. */
export const legalPages = data.pages as LegalPageContent[];
export const legalUpdated = data.updated;

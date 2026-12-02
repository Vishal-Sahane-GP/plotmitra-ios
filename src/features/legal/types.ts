/** Text of the Terms / Privacy documents (see termsContent.ts, privacyContent.ts) */

/** A piece of text: bold label, link (mailto:, tel:, https:) or plain. "\n" = line break */
export type Run = { t: string; bold?: boolean; href?: string };

export type Block =
  | { kind: 'p'; runs: Run[] }
  /** Numbered clause ("3.1.") shown with the number in its own column, as on the website */
  | { kind: 'clause'; num: string; runs: Run[] }
  /** Details block (Document, Version, Effective Date…) */
  | { kind: 'meta'; runs: Run[] }
  | { kind: 'ul' | 'ol'; items: Run[][] };

export type LegalSection = { id: string; title: string; declaration?: boolean; blocks: Block[] };

export type LegalDocData = {
  brand: string;
  title: string;
  subtitles: string[];
  /** Details under the title (Operating Entity, Version, dates…) */
  meta: Run[];
  sections: LegalSection[];
};

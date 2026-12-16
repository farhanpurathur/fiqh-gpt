/**
 * Contemporary fiqh (fiqh al-muasara / فقه المعاصرة) detection.
 *
 * Client-safe: used by the composer to decide whether to offer modern research
 * articles when the uploaded kithabs turn up nothing on the mas'ala.
 */

const KEYWORDS = [
  "muasara",
  "mu'asara",
  "muasira",
  "contemporary",
  "modern",
  "nawazil",
  "المعاصرة",
  "النوازل",
  // finance
  "crypto",
  "bitcoin",
  "ethereum",
  "nft",
  "token",
  "forex",
  "stock",
  "shares",
  "mutual fund",
  "sip",
  "insurance",
  "takaful",
  "mortgage",
  "credit card",
  "loan interest",
  "bank interest",
  "conventional bank",
  "cashback",
  "trading",
  "futures",
  "options",
  "leverage",
  "gst",
  "income tax",
  // medicine and biology
  "ivf",
  "surrogacy",
  "surrogate",
  "vaccine",
  "vaccination",
  "organ",
  "transplant",
  "stem cell",
  "cloning",
  "gene",
  "dna",
  "abortion",
  "euthanasia",
  "plastic surgery",
  "cosmetic surgery",
  "gender",
  "hormone",
  "brain death",
  "life support",
  // technology and modern life
  "artificial intelligence",
  "ai ",
  "chatbot",
  "deepfake",
  "video game",
  "esports",
  "gaming",
  "streaming",
  "youtube",
  "instagram",
  "tiktok",
  "social media",
  "online",
  "app store",
  "dropshipping",
  "affiliate",
  "influencer",
  "advertisement revenue",
  "photography",
  "space",
  "aeroplane",
  "airplane",
  "aircraft",
  "smart watch",
  "robot",
  "lottery",
  "betting",
  "gambling app",
  "e-wallet",
  "upi",
];

/** True when the question looks like a modern-issue (fiqh al-muasara) mas'ala. */
export function isContemporaryFiqh(question: string): boolean {
  const q = ` ${question.toLowerCase()} `;
  return KEYWORDS.some((k) => q.includes(k));
}

export type ResearchSource = {
  title: string;
  authors: string;
  year: string;
  venue: string;
  url: string;
  manhaj: string;
  note: string;
};

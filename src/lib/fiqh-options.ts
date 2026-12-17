export type Mode = "fatwa" | "faraid" | "zakat";
export type School = "shafii";
export type Language = "en" | "ar" | "ml" | "ur";

export const LANGUAGES: {
  value: Language;
  label: string;
  nativeLabel: string;
  promptName: string;
  rtl?: boolean;
}[] = [
  { value: "en", label: "English", nativeLabel: "English", promptName: "English" },
  {
    value: "ar",
    label: "Arabic",
    nativeLabel: "العربية",
    promptName: "Arabic (العربية)",
    rtl: true,
  },
  { value: "ml", label: "Malayalam", nativeLabel: "മലയാളം", promptName: "Malayalam (മലയാളം)" },
  { value: "ur", label: "Urdu", nativeLabel: "اردو", promptName: "Urdu (اردو)", rtl: true },
];

export const MODES: { value: Mode; label: string; arabic: string; blurb: string }[] = [
  {
    value: "fatwa",
    label: "Mas'ala",
    arabic: "المسألة",
    blurb: "Shafi'i rulings on worship, transactions, and daily life.",
  },
  {
    value: "faraid",
    label: "Faraid",
    arabic: "الفرائض",
    blurb: "Inheritance law with full share calculation for every heir.",
  },
  {
    value: "zakat",
    label: "Zakat",
    arabic: "الزكاة",
    blurb: "Zakat of wealth and zakat al-fitr with nisab checks.",
  },
];

export const SCHOOLS: { value: School; label: string; arabic: string }[] = [
  { value: "shafii", label: "Shafi'i", arabic: "الشافعي" },
];

export const TOPICS: { value: string; label: string }[] = [
  { value: "general", label: "General / all topics" },
  { value: "fatwa", label: "Mas'ala" },
  { value: "faraid", label: "Faraid (inheritance)" },
  { value: "zakat", label: "Zakat" },
];

export const SUGGESTIONS: Record<Mode, string[]> = {
  fatwa: [
    "Is it valid to combine Maghrib and Isha while travelling?",
    "What is the ruling on selling a debt for cash?",
    "Does touching one's wife break wudu?",
  ],
  faraid: [
    "A man died leaving a wife, 2 sons, 1 daughter and his mother. The estate is 240000.",
    "A woman died leaving her husband, her father and two full sisters.",
    "Explain how 'awl works with an example.",
  ],
  zakat: [
    "I have 12000 in cash, 90 grams of gold and 3000 of debt. How much zakat do I owe?",
    "How much zakat al-fitr for a family of six?",
    "Is zakat due on money saved for a house?",
  ],
};

export function modeLabel(mode: string): string {
  return MODES.find((m) => m.value === mode)?.label ?? "Mas'ala";
}

const ZAKAT_WORDS = [
  "zakat",
  "zakah",
  "zakath",
  "zakaat",
  "zakaah",
  "nisab",
  "nisaab",
  "nishab",
  "fitr",
  "fitrah",
  "fidya",
  "ushr",
  "sadaqat al-fitr",
  "زكاة",
  "زكوة",
  "نصاب",
  "الفطر",
];

const FARAID_WORDS = [
  "faraid",
  "farz",
  "inheritance",
  "inherit",
  "heir",
  "estate",
  "deceased",
  "died leaving",
  "death",
  "testament",
  "wasiyya",
  "mirath",
  "miraath",
  "waris",
  "warith",
  "'awl",
  "awl",
  "radd",
  "ميراث",
  "فرائض",
  "ورثة",
];

/**
 * Guess which section a question belongs to from its wording, so the
 * Mas'ala / Faraid / Zakat selector follows the question automatically.
 */
export function detectMode(text: string): Mode {
  const lower = text.toLowerCase();
  if (ZAKAT_WORDS.some((w) => lower.includes(w))) return "zakat";
  if (FARAID_WORDS.some((w) => lower.includes(w))) return "faraid";
  return "fatwa";
}

export function schoolLabel(school: string): string {
  return SCHOOLS.find((s) => s.value === school)?.label ?? "Shafi'i";
}

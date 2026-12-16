/** Parse a CSV/Excel ledger or trial balance and map its rows onto zakat fields. */

import { BUSINESS_FIELDS } from "@/lib/zakat-business";

export type SheetTable = {
  name: string;
  headers: string[];
  rows: string[][];
};

export type MappedRow = {
  id: string;
  label: string;
  amount: number;
  /** Target business field key, or "" to skip this row. */
  fieldKey: string;
  /** True when the field was guessed rather than chosen by the user. */
  guessed: boolean;
};

/** Keywords that point a ledger line at one of the guided balance-sheet fields. */
const KEYWORDS: { key: string; words: string[] }[] = [
  { key: "cash", words: ["cash in hand", "petty cash", "cash", "till"] },
  { key: "bank", words: ["bank", "current account", "savings", "deposit account"] },
  { key: "stock", words: ["stock", "inventory", "trade goods", "merchandise", "goods for resale"] },
  { key: "raw_materials", words: ["raw material", "raw-materials", "consumables"] },
  { key: "finished_goods", words: ["finished good", "finished stock"] },
  { key: "wip", words: ["work in progress", "work-in-progress", "wip"] },
  {
    key: "receivables_good",
    words: ["accounts receivable", "trade receivable", "debtors", "receivable", "sundry debtors"],
  },
  {
    key: "receivables_doubtful",
    words: ["doubtful", "bad debt", "provision for doubtful", "irrecoverable"],
  },
  { key: "prepayments", words: ["prepaid", "prepayment", "advance to supplier", "advances paid"] },
  {
    key: "trade_investments",
    words: ["investment", "shares held", "securities", "marketable", "trading portfolio"],
  },
  {
    key: "fixed_assets",
    words: [
      "fixed asset",
      "property",
      "premises",
      "building",
      "land",
      "machinery",
      "plant",
      "equipment",
      "vehicle",
      "furniture",
      "depreciation",
    ],
  },
  {
    key: "payables",
    words: ["accounts payable", "trade payable", "creditors", "payable", "accrued", "salaries due", "wages payable"],
  },
  { key: "loan_current", words: ["loan", "instal", "borrowing", "overdraft", "finance lease"] },
];

const norm = (s: string) => s.toLowerCase().replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim();

export function guessFieldKey(label: string): string {
  const l = norm(label);
  if (!l) return "";
  let best = "";
  let bestLen = 0;
  for (const { key, words } of KEYWORDS) {
    for (const w of words) {
      if (l.includes(w) && w.length > bestLen) {
        best = key;
        bestLen = w.length;
      }
    }
  }
  return best;
}

/** Strip currency symbols, thousands separators, and bracketed negatives. */
export function parseAmount(raw: unknown): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  const s = String(raw ?? "").trim();
  if (!s) return 0;
  const negative = /^\(.*\)$/.test(s) || s.startsWith("-");
  const digits = s.replace(/[()]/g, "").replace(/[^0-9.,-]/g, "").replace(/,/g, "");
  const n = Number(digits.replace(/-/g, ""));
  if (!Number.isFinite(n)) return 0;
  return negative ? -n : n;
}

const LABEL_HINTS = ["account", "description", "particular", "name", "item", "head", "ledger"];
const AMOUNT_HINTS = ["amount", "balance", "value", "total", "debit", "closing", "credit"];

function score(header: string, hints: string[]) {
  const h = norm(header);
  let s = -1;
  hints.forEach((hint, i) => {
    if (h.includes(hint)) s = Math.max(s, hints.length - i);
  });
  return s;
}

/** Pick the most likely label and amount columns from the headers. */
export function guessColumns(table: SheetTable): { labelCol: number; amountCol: number } {
  let labelCol = 0;
  let amountCol = table.headers.length > 1 ? table.headers.length - 1 : 0;
  let bestLabel = -1;
  let bestAmount = -1;

  table.headers.forEach((h, i) => {
    const ls = score(h, LABEL_HINTS);
    if (ls > bestLabel) {
      bestLabel = ls;
      if (ls >= 0) labelCol = i;
    }
    const as = score(h, AMOUNT_HINTS);
    if (as > bestAmount) {
      bestAmount = as;
      if (as >= 0) amountCol = i;
    }
  });

  if (bestAmount < 0) {
    // Fall back to the right-most column that mostly parses as numbers.
    for (let i = table.headers.length - 1; i >= 0; i--) {
      const vals = table.rows.slice(0, 20).map((r) => parseAmount(r[i]));
      const hits = vals.filter((v) => v !== 0).length;
      if (hits >= Math.max(1, Math.floor(vals.length / 3))) {
        amountCol = i;
        break;
      }
    }
  }
  if (amountCol === labelCol && table.headers.length > 1) {
    amountCol = labelCol === 0 ? table.headers.length - 1 : 0;
  }
  return { labelCol, amountCol };
}

export function buildRows(table: SheetTable, labelCol: number, amountCol: number): MappedRow[] {
  return table.rows
    .map((r, i) => {
      const label = String(r[labelCol] ?? "").trim();
      const amount = Math.abs(parseAmount(r[amountCol]));
      const key = guessFieldKey(label);
      return { id: `${i}`, label, amount, fieldKey: key, guessed: Boolean(key) };
    })
    .filter((r) => r.label && r.amount > 0);
}

/** Sum mapped rows into the balance-sheet amounts map used by the form. */
export function rowsToAmounts(rows: MappedRow[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    if (!r.fieldKey) continue;
    out[r.fieldKey] = (out[r.fieldKey] ?? 0) + r.amount;
  }
  return out;
}

export const FIELD_OPTIONS = BUSINESS_FIELDS.map((f) => ({
  value: f.key,
  label: `${f.label}${f.kind === "liability" ? " (liability)" : ""}`,
}));

/** Read a CSV/XLSX/XLS file into simple tables, one per sheet. */
export async function readWorkbook(file: File): Promise<SheetTable[]> {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  return wb.SheetNames.map((name) => {
    const sheet = wb.Sheets[name];
    if (!sheet) return { name, headers: [], rows: [] };
    const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false, raw: false });
    const cells = grid.map((row) => (row ?? []).map((c) => (c == null ? "" : String(c))));
    // The header is the first row with at least two non-empty cells.
    const headerIdx = cells.findIndex((r) => r.filter((c) => c.trim()).length >= 2);
    const headerRow = headerIdx < 0 ? undefined : cells[headerIdx];
    if (!headerRow) return { name, headers: [], rows: [] };
    const headers = headerRow.map((h, i) => h.trim() || `Column ${i + 1}`);
    const rows = cells.slice(headerIdx + 1).filter((r) => r.some((c) => c.trim()));
    return { name, headers, rows };
  }).filter((t) => t.headers.length > 0);
}

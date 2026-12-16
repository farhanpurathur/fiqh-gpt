/** Business zakat (zakat al-maal for a firm) — pure functions, no I/O. */

import { DEFAULT_ZAKAT_SETTINGS, type ZakatSettings } from "@/lib/zakat";

export type Calendar = "lunar" | "solar";
export type NisabBasis = "gold" | "silver";
export type Treatment = "zakatable" | "non_zakatable" | "partial";

export type BusinessLine = {
  /** Stable key so imported ledger rows can be matched back to a field. */
  key: string;
  label: string;
  amount: number;
  /** Liabilities are subtracted from the base. */
  kind: "asset" | "liability";
  treatment: Treatment;
  /** For `partial`, the zakatable share, 0–1. */
  share?: number;
  reason?: string;
};

export type BusinessInput = {
  lines: BusinessLine[];
  nisabBasis?: NisabBasis;
  calendar?: Calendar;
  currency?: string;
};

export type BusinessResult = {
  counted: { label: string; amount: number; counted: number; kind: BusinessLine["kind"] }[];
  excluded: { label: string; amount: number; reason: string }[];
  zakatableAssets: number;
  deductibleLiabilities: number;
  netBase: number;
  nisabBasis: NisabBasis;
  nisabValue: number;
  aboveNisab: boolean;
  calendar: Calendar;
  rate: number;
  zakatDue: number;
  currency: string;
};

/** The guided balance-sheet fields, in the order the form shows them. */
export const BUSINESS_FIELDS: {
  key: string;
  label: string;
  kind: BusinessLine["kind"];
  treatment: Treatment;
  hint: string;
}[] = [
  { key: "cash", label: "Cash in hand", kind: "asset", treatment: "zakatable", hint: "Petty cash and tills." },
  { key: "bank", label: "Bank balances", kind: "asset", treatment: "zakatable", hint: "Current and savings accounts of the firm." },
  { key: "stock", label: "Trade goods / stock", kind: "asset", treatment: "zakatable", hint: "Goods held for resale, at today's market value — not cost." },
  { key: "raw_materials", label: "Raw materials", kind: "asset", treatment: "zakatable", hint: "Materials that become part of the goods sold." },
  { key: "finished_goods", label: "Finished goods", kind: "asset", treatment: "zakatable", hint: "Manufactured stock ready for sale." },
  { key: "wip", label: "Work in progress", kind: "asset", treatment: "zakatable", hint: "Partly finished goods; some schools value these at material cost only." },
  { key: "receivables_good", label: "Receivables expected to be paid", kind: "asset", treatment: "zakatable", hint: "Debts owed to the firm that are realistically recoverable." },
  { key: "receivables_doubtful", label: "Doubtful receivables", kind: "asset", treatment: "non_zakatable", hint: "Excluded until actually received." },
  { key: "prepayments", label: "Prepayments recoverable", kind: "asset", treatment: "zakatable", hint: "Advances that will come back as cash or goods." },
  { key: "trade_investments", label: "Short-term investments held for trade", kind: "asset", treatment: "zakatable", hint: "Shares and instruments bought to resell." },
  { key: "fixed_assets", label: "Premises, machinery, vehicles", kind: "asset", treatment: "non_zakatable", hint: "Operating assets are not zakatable." },
  { key: "payables", label: "Short-term payables", kind: "liability", treatment: "zakatable", hint: "Supplier bills, salaries, and dues falling within the year." },
  { key: "loan_current", label: "Loan instalments due this year", kind: "liability", treatment: "zakatable", hint: "Only the portion due within the hawl year is deducted." },
];

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);

/** Turn a plain amounts map from the balance-sheet form into engine lines. */
export function linesFromAmounts(amounts: Record<string, number | string | undefined>): BusinessLine[] {
  return BUSINESS_FIELDS.map((f) => {
    const line: BusinessLine = {
      key: f.key,
      label: f.label,
      amount: num(amounts[f.key]),
      kind: f.kind,
      treatment: f.treatment,
    };
    if (f.treatment === "non_zakatable") {
      line.reason =
        f.key === "fixed_assets"
          ? "Assets used to run the business, not held for sale."
          : "Not counted until it is actually received.";
    }
    return line;
  }).filter((l) => l.amount > 0);

}

export function calculateBusinessZakat(
  input: BusinessInput,
  settings: ZakatSettings = DEFAULT_ZAKAT_SETTINGS,
): BusinessResult {
  const nisabBasis = input.nisabBasis ?? "silver";
  const calendar = input.calendar ?? "lunar";
  const counted: BusinessResult["counted"] = [];
  const excluded: BusinessResult["excluded"] = [];

  let zakatableAssets = 0;
  let deductibleLiabilities = 0;

  for (const line of input.lines) {
    const amount = num(line.amount);
    if (amount <= 0) continue;
    if (line.treatment === "non_zakatable") {
      excluded.push({ label: line.label, amount, reason: line.reason ?? "Excluded from the base." });
      continue;
    }
    const share = line.treatment === "partial" ? Math.min(1, Math.max(0, line.share ?? 0)) : 1;
    const value = amount * share;
    if (value <= 0) {
      excluded.push({ label: line.label, amount, reason: line.reason ?? "Counted at nil." });
      continue;
    }
    counted.push({ label: line.label, amount, counted: value, kind: line.kind });
    if (line.kind === "liability") deductibleLiabilities += value;
    else zakatableAssets += value;
  }

  const netBase = Math.max(0, zakatableAssets - deductibleLiabilities);
  const nisabValue =
    nisabBasis === "gold"
      ? settings.gold_nisab_grams * settings.gold_price_per_gram
      : settings.silver_nisab_grams * settings.silver_price_per_gram;
  const aboveNisab = netBase >= nisabValue;
  const rate = calendar === "solar" ? 0.02577 : 0.025;

  return {
    counted,
    excluded,
    zakatableAssets,
    deductibleLiabilities,
    netBase,
    nisabBasis,
    nisabValue,
    aboveNisab,
    calendar,
    rate,
    zakatDue: aboveNisab ? netBase * rate : 0,
    currency: input.currency ?? settings.currency ?? "USD",
  };
}

export type OwnerShare = { name: string; sharePercent: number; amount: number };

/** Split the amount due across the cap table, by share percentage. */
export function splitByOwners(
  zakatDue: number,
  owners: { name: string; share_percent: number | string }[],
): OwnerShare[] {
  const rows = owners
    .map((o) => ({ name: o.name, sharePercent: num(o.share_percent) }))
    .filter((o) => o.sharePercent > 0);
  const total = rows.reduce((a, o) => a + o.sharePercent, 0);
  if (total <= 0) return [];
  return rows.map((o) => ({
    ...o,
    amount: (zakatDue * o.sharePercent) / total,
  }));
}

export function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

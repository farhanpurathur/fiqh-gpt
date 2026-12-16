import { Lightbulb } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { Mode } from "@/lib/fiqh-options";

const HEIRS: { heir: string; arabic: string; share: string; note: string }[] = [
  { heir: "Husband", arabic: "الزوج", share: "1/2 — or 1/4", note: "1/4 when the deceased left children or a son's children" },
  { heir: "Wife", arabic: "الزوجة", share: "1/4 — or 1/8", note: "1/8 with children; co-wives share the one portion" },
  { heir: "Son", arabic: "الابن", share: "Residue ('asaba)", note: "Takes what remains; a son takes twice a daughter's share" },
  { heir: "Daughter", arabic: "البنت", share: "1/2 — two or more 2/3", note: "Becomes residuary alongside a son (2:1)" },
  { heir: "Father", arabic: "الأب", share: "1/6 + residue", note: "1/6 with a son; otherwise residue as well" },
  { heir: "Mother", arabic: "الأم", share: "1/6 — or 1/3", note: "1/6 with children or two or more siblings, else 1/3" },
  { heir: "Grandfather (paternal)", arabic: "الجد", share: "1/6 + residue", note: "Blocked by the father" },
  { heir: "Grandmother", arabic: "الجدة", share: "1/6", note: "Blocked by the mother; shared if more than one" },
  { heir: "Son's son", arabic: "ابن الابن", share: "Residue", note: "Blocked by a son" },
  { heir: "Son's daughter", arabic: "بنت الابن", share: "1/2, 2/3 or 1/6", note: "1/6 to complete 2/3 with one daughter" },
  { heir: "Full sister", arabic: "الأخت الشقيقة", share: "1/2 — two or more 2/3", note: "Blocked by son, son's son or father" },
  { heir: "Paternal half-sister", arabic: "الأخت لأب", share: "1/2, 2/3 or 1/6", note: "Blocked by a full brother" },
  { heir: "Full / paternal brother", arabic: "الأخ", share: "Residue", note: "Blocked by son, son's son or father" },
  { heir: "Maternal sibling", arabic: "ولد الأم", share: "1/6 — two or more 1/3 shared", note: "Male and female share equally" },
];

const ZAKAT_ITEMS: { item: string; arabic: string; nisab: string; rate: string }[] = [
  { item: "Cash and bank savings", arabic: "النقود", nisab: "Value of 85 g gold or 595 g silver", rate: "2.5%" },
  { item: "Gold", arabic: "الذهب", nisab: "85 grams", rate: "2.5%" },
  { item: "Silver", arabic: "الفضة", nisab: "595 grams", rate: "2.5%" },
  { item: "Trade goods / business stock", arabic: "عروض التجارة", nisab: "Same as cash, at market value", rate: "2.5%" },
  { item: "Receivables you expect back", arabic: "الديون المرجوة", nisab: "Counted with cash", rate: "2.5%" },
  { item: "Shares and investments", arabic: "الأسهم", nisab: "Counted with cash (zakatable assets)", rate: "2.5%" },
  { item: "Crops and fruit", arabic: "الزروع والثمار", nisab: "5 wasq ≈ 653 kg", rate: "10% rain-fed, 5% irrigated" },
  { item: "Camels, cattle, sheep and goats", arabic: "الأنعام", nisab: "5 camels / 30 cattle / 40 sheep", rate: "Per the livestock tables" },
  { item: "Mined treasure (rikaz)", arabic: "الركاز", nisab: "None", rate: "20%, due at once" },
  { item: "Zakat al-fitr (of the body)", arabic: "زكاة الفطر", nisab: "Food surplus on Eid night", rate: "One sa' (~2.5–3 kg) per person" },
];

const NOT_ZAKATABLE = [
  "The home you live in, your furniture and personal clothing",
  "A car or tools used for work, not for resale",
  "Jewellery in regular personal use (Shafi'i, Maliki, Hanbali; the Hanafis do charge zakat on it)",
  "Debts you owe — these are deducted before the calculation",
];

export function TipsDialog({ mode }: { mode: Mode }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-[13px] text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
        >
          <Lightbulb className="size-3.5" /> Tips
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "faraid"
              ? "Faraid tips — heirs and their portions"
              : mode === "zakat"
                ? "Zakat tips — what zakat is due on"
                : "Mas'ala tips — asking well"}
          </DialogTitle>
          <DialogDescription>
            {mode === "faraid"
              ? "Tell the assistant every surviving relative and the value of the estate, and it will work out the shares."
              : mode === "zakat"
                ? "Give your figures for each item below and the assistant will check the nisab and the amount due."
                : "The more precise the question, the more precise the ruling."}
          </DialogDescription>
        </DialogHeader>

        {mode === "faraid" ? <HeirTable /> : mode === "zakat" ? <ZakatTips /> : <MasalaTips />}
      </DialogContent>
    </Dialog>
  );
}

function HeirTable() {
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-surface text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-start">Heir</th>
              <th className="px-3 py-2 text-start">Arabic</th>
              <th className="px-3 py-2 text-start">Portion</th>
              <th className="px-3 py-2 text-start">When</th>
            </tr>
          </thead>
          <tbody>
            {HEIRS.map((h) => (
              <tr key={h.heir} className="border-t border-border align-top">
                <td className="px-3 py-2 font-medium">{h.heir}</td>
                <td className="px-3 py-2 font-arabic" dir="rtl">
                  {h.arabic}
                </td>
                <td className="px-3 py-2">{h.share}</td>
                <td className="px-3 py-2 text-muted-foreground">{h.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        <li>Funeral costs, debts and a bequest of up to one third come out first.</li>
        <li>When the fixed shares add up to more than the estate the shares are reduced ('awl).</li>
        <li>When something is left over and there is no residuary heir it is returned (radd).</li>
      </ul>
    </div>
  );
}

function ZakatTips() {
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-surface text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-start">Item</th>
              <th className="px-3 py-2 text-start">Arabic</th>
              <th className="px-3 py-2 text-start">Nisab</th>
              <th className="px-3 py-2 text-start">Rate</th>
            </tr>
          </thead>
          <tbody>
            {ZAKAT_ITEMS.map((z) => (
              <tr key={z.item} className="border-t border-border align-top">
                <td className="px-3 py-2 font-medium">{z.item}</td>
                <td className="px-3 py-2 font-arabic" dir="rtl">
                  {z.arabic}
                </td>
                <td className="px-3 py-2 text-muted-foreground">{z.nisab}</td>
                <td className="px-3 py-2">{z.rate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <p className="text-sm font-medium">No zakat is due on</p>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {NOT_ZAKATABLE.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </div>
      <p className="text-sm text-muted-foreground">
        Wealth must also be held for a full lunar year (hawl) before zakat falls due, except crops,
        which are due at harvest.
      </p>
    </div>
  );
}

function MasalaTips() {
  return (
    <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
      <li>Pick a school of thought for a single ruling, or “General” to compare all four.</li>
      <li>Describe the situation, not just the label — who, what, when and where it happened.</li>
      <li>Mention anything that changes the ruling: travel, illness, a contract, an oath.</li>
      <li>Ask one question at a time so the answer stays focused with its citations.</li>
      <li>
        If the library has no passage on your case, send it to the mas'ala council from the sidebar
        and a scholar will answer you.
      </li>
    </ul>
  );
}

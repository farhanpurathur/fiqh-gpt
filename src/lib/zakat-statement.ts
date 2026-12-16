import { formatMoney, type OwnerShare } from "@/lib/zakat-business";

export type StatementData = {
  firmName: string;
  businessType: string;
  label: string;
  date: string;
  currency: string;
  calendar: string;
  nisabBasis: string;
  school: string;
  lines: { label: string; amount: number; kind: "asset" | "liability" }[];
  zakatableAssets: number;
  deductibleLiabilities: number;
  netBase: number;
  nisabValue: number;
  aboveNisab: boolean;
  rate: number;
  zakatDue: number;
  splits: OwnerShare[];
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function buildHtml(d: StatementData) {
  const row = (label: string, value: string, strong = false) =>
    `<tr><td>${esc(label)}</td><td class="num${strong ? " strong" : ""}">${esc(value)}</td></tr>`;

  const lineRows = d.lines
    .map((l) =>
      row(
        l.kind === "liability" ? `${l.label} (deducted)` : l.label,
        `${l.kind === "liability" ? "−" : ""}${formatMoney(l.amount, d.currency)}`,
      ),
    )
    .join("");

  const splitRows = d.splits.length
    ? `<h2>Per-owner split</h2><table>${d.splits
        .map((s) =>
          row(`${s.name} — ${s.sharePercent}%`, formatMoney(s.amount, d.currency)),
        )
        .join("")}</table>`
    : "";

  return `<!doctype html><html><head><meta charset="utf-8" />
<title>Zakat statement — ${esc(d.firmName)}</title>
<style>
  body { font-family: Georgia, 'Times New Roman', serif; color:#1a1a1a; margin:48px; line-height:1.5; }
  h1 { font-size:22px; margin:0 0 4px; }
  h2 { font-size:14px; text-transform:uppercase; letter-spacing:.08em; margin:28px 0 8px; color:#555; }
  .meta { font-size:12px; color:#555; }
  table { width:100%; border-collapse:collapse; font-size:13px; }
  td { padding:6px 0; border-bottom:1px solid #eee; }
  td.num { text-align:right; font-variant-numeric:tabular-nums; }
  .strong { font-weight:700; }
  .total { margin-top:20px; padding:14px 18px; background:#f4f1ea; border:1px solid #ddd6c5;
           display:flex; justify-content:space-between; font-size:18px; font-weight:700; }
  footer { margin-top:36px; font-size:11px; color:#777; border-top:1px solid #eee; padding-top:12px; }
  @media print { body { margin:24px; } }
</style></head><body>
<h1>Zakat al-Maal statement</h1>
<div class="meta">${esc(d.firmName)} · ${esc(d.businessType)} · ${esc(d.label)}<br/>
Issued ${esc(d.date)} · Currency ${esc(d.currency)} · ${esc(d.calendar)} year · ${esc(d.nisabBasis)} nisab · ${esc(d.school)}</div>

<h2>Balance sheet items</h2>
<table>${lineRows}</table>

<h2>Calculation</h2>
<table>
${row("Zakatable assets", formatMoney(d.zakatableAssets, d.currency))}
${row("Deductible liabilities", `−${formatMoney(d.deductibleLiabilities, d.currency)}`)}
${row("Net zakatable base", formatMoney(d.netBase, d.currency), true)}
${row("Nisab threshold", formatMoney(d.nisabValue, d.currency))}
${row("Above nisab", d.aboveNisab ? "Yes" : "No — no zakat due")}
${row("Rate applied", `${(d.rate * 100).toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}%`)}
</table>

<div class="total"><span>Zakat due</span><span>${esc(formatMoney(d.zakatDue, d.currency))}</span></div>

${splitRows}

<footer>Prepared with FiqhGPT. This statement is a calculation aid based on the figures entered and the
selected school's method. For binding rulings on disputed items, refer the case to a qualified fatwa council.</footer>
</body></html>`;
}

/** Opens a print-ready statement in a new tab; the user saves it as PDF. */
export function printZakatStatement(data: StatementData) {
  const win = window.open("", "_blank", "width=900,height=1000");
  if (!win) return false;
  win.document.write(buildHtml(data));
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 400);
  return true;
}

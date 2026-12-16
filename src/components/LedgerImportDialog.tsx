import { useRef, useState } from "react";
import { FileSpreadsheet, Upload, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  readWorkbook,
  guessColumns,
  buildRows,
  rowsToAmounts,
  FIELD_OPTIONS,
  type MappedRow,
  type SheetTable,
} from "@/lib/ledger-import";
import { formatMoney } from "@/lib/zakat-business";

const SKIP = "__skip__";

export function LedgerImportDialog({
  open,
  onOpenChange,
  currency,
  onApply,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  currency: string;
  onApply: (amounts: Record<string, number>, mode: "replace" | "add") => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [tables, setTables] = useState<SheetTable[]>([]);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [labelCol, setLabelCol] = useState(0);
  const [amountCol, setAmountCol] = useState(1);
  const [rows, setRows] = useState<MappedRow[]>([]);
  const [busy, setBusy] = useState(false);

  const table = tables[sheetIdx];

  const loadSheet = (list: SheetTable[], idx: number) => {
    const t = list[idx];
    if (!t) return;
    const cols = guessColumns(t);
    setLabelCol(cols.labelCol);
    setAmountCol(cols.amountCol);
    setRows(buildRows(t, cols.labelCol, cols.amountCol));
  };

  const handleFile = async (file: File) => {
    setBusy(true);
    try {
      const list = await readWorkbook(file);
      if (list.length === 0) {
        toast.error("No readable rows found in that file.");
        return;
      }
      setFileName(file.name);
      setTables(list);
      setSheetIdx(0);
      loadSheet(list, 0);
    } catch {
      toast.error("Could not read that file. Use a .csv, .xlsx or .xls export.");
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setTables([]);
    setRows([]);
    setFileName("");
  };

  const mappedCount = rows.filter((r) => r.fieldKey).length;
  const total = rows.filter((r) => r.fieldKey).reduce((a, r) => a + r.amount, 0);

  const apply = (mode: "replace" | "add") => {
    const amounts = rowsToAmounts(rows);
    if (Object.keys(amounts).length === 0) {
      toast.error("Match at least one line to a zakat field first.");
      return;
    }
    onApply(amounts, mode);
    onOpenChange(false);
    reset();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) reset();
      }}
    >
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="size-5 text-primary" /> Import from CSV or Excel
          </DialogTitle>
          <DialogDescription>
            Upload a trial balance or ledger export. Each line is matched to a zakat field — review
            and correct before applying.
          </DialogDescription>
        </DialogHeader>

        {tables.length === 0 ? (
          <div
            className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border py-12 text-center"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) void handleFile(f);
            }}
          >
            <Upload className="size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Drop a .csv, .xlsx or .xls file here, or choose one.
            </p>
            <Button disabled={busy} onClick={() => fileRef.current?.click()}>
              {busy ? "Reading..." : "Choose file"}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = "";
              }}
            />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <FileSpreadsheet className="size-4" /> {fileName}
              <Button variant="ghost" size="sm" onClick={reset}>
                Choose another
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <Label className="text-xs">Sheet</Label>
                <Select
                  value={String(sheetIdx)}
                  onValueChange={(v) => {
                    const i = Number(v);
                    setSheetIdx(i);
                    loadSheet(tables, i);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {tables.map((t, i) => (
                      <SelectItem key={t.name} value={String(i)}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs">Account column</Label>
                <Select
                  value={String(labelCol)}
                  onValueChange={(v) => {
                    const i = Number(v);
                    setLabelCol(i);
                    if (table) setRows(buildRows(table, i, amountCol));
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {table?.headers.map((h, i) => (
                      <SelectItem key={`${h}-${i}`} value={String(i)}>
                        {h}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs">Amount column</Label>
                <Select
                  value={String(amountCol)}
                  onValueChange={(v) => {
                    const i = Number(v);
                    setAmountCol(i);
                    if (table) setRows(buildRows(table, labelCol, i));
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {table?.headers.map((h, i) => (
                      <SelectItem key={`${h}-${i}`} value={String(i)}>
                        {h}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Separator />

            {rows.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No lines with an amount were found. Try a different column.
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {mappedCount} of {rows.length} lines matched
                  </span>
                  <span>Total counted: {formatMoney(total, currency)}</span>
                </div>
                <div className="max-h-[40vh] space-y-1.5 overflow-y-auto pr-1">
                  {rows.map((row) => (
                    <div
                      key={row.id}
                      className="grid items-center gap-2 rounded-lg border border-border px-3 py-2 sm:grid-cols-[1fr_auto_14rem]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm">{row.label}</p>
                        {row.guessed && row.fieldKey && (
                          <Badge variant="secondary" className="mt-1 gap-1 text-[10px]">
                            <Sparkles className="size-3" /> auto-matched
                          </Badge>
                        )}
                      </div>
                      <span className="text-sm tabular-nums">
                        {formatMoney(row.amount, currency)}
                      </span>
                      <Select
                        value={row.fieldKey || SKIP}
                        onValueChange={(v) =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.id === row.id
                                ? { ...r, fieldKey: v === SKIP ? "" : v, guessed: false }
                                : r,
                            ),
                          )
                        }
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={SKIP}>Skip this line</SelectItem>
                          {FIELD_OPTIONS.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => apply("add")} disabled={mappedCount === 0}>
                Add to current figures
              </Button>
              <Button onClick={() => apply("replace")} disabled={mappedCount === 0}>
                Replace balance sheet
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

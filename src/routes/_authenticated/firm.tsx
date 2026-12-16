import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Plus,
  ArrowLeft,
  Save,
  Trash2,
  UserPlus,
  Printer,
  X,
  FileSpreadsheet,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";

import {
  listFirms,
  createFirm,
  getFirm,
  saveZakatRun,
  deleteZakatRun,
  inviteMember,
  removeMember,
  saveOwners,
  BUSINESS_TYPES,
  FIRM_ROLES,
  type Firm,
  type FirmMember,
  type FirmOwner,
  type ZakatRun,
} from "@/lib/firm.functions";
import {
  BUSINESS_FIELDS,
  linesFromAmounts,
  calculateBusinessZakat,
  splitByOwners,
  formatMoney,
  type BusinessResult,
  type OwnerShare,
} from "@/lib/zakat-business";
import { printZakatStatement } from "@/lib/zakat-statement";
import { SCHOOLS } from "@/lib/fiqh-options";
import { LedgerImportDialog } from "@/components/LedgerImportDialog";

export const Route = createFileRoute("/_authenticated/firm")({
  head: () => ({
    meta: [
      { title: "Firm workspace — FiqhGPT Zakat" },
      {
        name: "description",
        content:
          "Calculate zakat al-maal for your business from the balance sheet, with nisab checks and per-owner splits.",
      },
      { property: "og:title", content: "Firm workspace — FiqhGPT Zakat" },
      {
        property: "og:description",
        content: "Business zakat calculator for firms and enterprises.",
      },
    ],
  }),
  component: FirmWorkspace,
});

function FirmWorkspace() {
  const [selectedFirmId, setSelectedFirmId] = useState<string | null>(null);

  if (selectedFirmId) {
    return (
      <FirmDetail
        firmId={selectedFirmId}
        onBack={() => setSelectedFirmId(null)}
      />
    );
  }
  return <FirmList onSelect={setSelectedFirmId} />;
}

/* ----------------------------- Firm list ----------------------------- */

function FirmList({ onSelect }: { onSelect: (id: string) => void }) {
  const listFirmsFn = useServerFn(listFirms);
  const createFirmFn = useServerFn(createFirm);
  const queryClient = useQueryClient();

  const { data: firms, isLoading } = useQuery({
    queryKey: ["firms"],
    queryFn: listFirmsFn,
  });

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: "",
    businessType: "trading",
    school: "general",
    currency: "USD",
    nisabBasis: "silver" as "gold" | "silver",
    calendar: "lunar" as "lunar" | "solar",
    hawlStart: new Date().toISOString().slice(0, 10),
  });

  const createMutation = useMutation({
    mutationFn: (input: typeof form) => createFirmFn({ data: input }),
    onSuccess: (firm) => {
      toast.success(`Firm "${firm.name}" created`);
      queryClient.invalidateQueries({ queryKey: ["firms"] });
      setShowCreate(false);
      setForm({ ...form, name: "" });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <AppShell>
      <div className="mx-auto h-full max-w-3xl overflow-y-auto px-4 py-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">Firm workspace</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Zakat al-maal for businesses — connect your books and get a defensible statement.
            </p>
          </div>
          <Button onClick={() => setShowCreate((v) => !v)}>
            <Plus className="size-4" /> New firm
          </Button>
        </div>

        {showCreate && (
          <Card className="mt-6">
            <CardHeader>
              <CardTitle>Create a firm</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label>Firm name</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Al-Salam Trading Co."
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Business type</Label>
                <Select
                  value={form.businessType}
                  onValueChange={(v) => setForm({ ...form, businessType: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BUSINESS_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>School (madhhab)</Label>
                <Select
                  value={form.school}
                  onValueChange={(v) => setForm({ ...form, school: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SCHOOLS.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Currency</Label>
                <Input
                  value={form.currency}
                  onChange={(e) =>
                    setForm({ ...form, currency: e.target.value.toUpperCase().slice(0, 3) })
                  }
                  placeholder="USD"
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Nisab basis</Label>
                <Select
                  value={form.nisabBasis}
                  onValueChange={(v) =>
                    setForm({ ...form, nisabBasis: v as "gold" | "silver" })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="silver">Silver (595 g)</SelectItem>
                    <SelectItem value="gold">Gold (85 g)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Calendar</Label>
                <Select
                  value={form.calendar}
                  onValueChange={(v) =>
                    setForm({ ...form, calendar: v as "lunar" | "solar" })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="lunar">Lunar (2.5%)</SelectItem>
                    <SelectItem value="solar">Solar (2.577%)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Hawl start date</Label>
                <Input
                  type="date"
                  value={form.hawlStart}
                  onChange={(e) => setForm({ ...form, hawlStart: e.target.value })}
                />
              </div>
              <div className="flex items-end">
                <Button
                  className="w-full"
                  disabled={!form.name.trim() || createMutation.isPending}
                  onClick={() => createMutation.mutate(form)}
                >
                  {createMutation.isPending ? "Creating..." : "Create firm"}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="mt-6 space-y-3">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : !firms || firms.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                <Building2 className="size-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  No firms yet. Create one to start calculating business zakat.
                </p>
              </CardContent>
            </Card>
          ) : (
            firms.map((firm: Firm) => (
              <Card
                key={firm.id}
                className="cursor-pointer transition-colors hover:border-primary/50"
                onClick={() => onSelect(firm.id)}
              >
                <CardContent className="flex items-center justify-between py-4">
                  <div>
                    <h3 className="font-medium">{firm.name}</h3>
                    <p className="text-xs text-muted-foreground">
                      {BUSINESS_TYPES.find((t) => t.value === firm.business_type)?.label ?? firm.business_type}
                      {" · "}
                      {firm.currency}
                      {" · "}
                      {firm.calendar === "lunar" ? "Lunar" : "Solar"}
                    </p>
                  </div>
                  <Button variant="ghost" size="sm">
                    Open →
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        <div className="mt-6">
          <Link to="/">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="size-4" /> Back to chat
            </Button>
          </Link>
        </div>
      </div>
    </AppShell>
  );
}

/* --------------------------- Firm detail --------------------------- */

function FirmDetail({ firmId, onBack }: { firmId: string; onBack: () => void }) {
  const getFirmFn = useServerFn(getFirm);
  const saveRunFn = useServerFn(saveZakatRun);
  const deleteRunFn = useServerFn(deleteZakatRun);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["firm", firmId],
    queryFn: () => {
      const input: { firmId: string } = { firmId };
      return getFirmFn({ data: input });
    },
  });

  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [result, setResult] = useState<BusinessResult | null>(null);
  const [runLabel, setRunLabel] = useState("");
  const [showImport, setShowImport] = useState(false);

  const applyImport = (imported: Record<string, number>, mode: "replace" | "add") => {
    setAmounts((prev) => {
      const base = mode === "replace" ? {} : prev;
      const next: Record<string, string> = { ...base };
      for (const [key, value] of Object.entries(imported)) {
        const existing = mode === "add" ? Number(prev[key] ?? 0) || 0 : 0;
        next[key] = String(existing + value);
      }
      return next;
    });
    setResult(null);
    toast.success(
      `${Object.keys(imported).length} zakat fields ${mode === "replace" ? "filled" : "updated"} from your file`,
    );
  };

  const firm = data?.firm;

  const handleCalculate = () => {
    if (!firm) return;
    const numericAmounts: Record<string, number | string | undefined> = {};
    for (const [k, v] of Object.entries(amounts)) {
      numericAmounts[k] = v === "" ? undefined : Number(v);
    }
    const lines = linesFromAmounts(numericAmounts);
    const res = calculateBusinessZakat({
      lines,
      nisabBasis: firm.nisab_basis as "gold" | "silver",
      calendar: firm.calendar as "lunar" | "solar",
      currency: firm.currency,
    });
    setResult(res);
  };

  const saveMutation = useMutation({
    mutationFn: (input: {
      firmId: string;
      label: string;
      periodStart: string | null;
      periodEnd: string | null;
      calendar: "lunar" | "solar";
      nisabBasis: "gold" | "silver";
      currency: string;
      inputs: Record<string, string | number | boolean | null>;
      result: Record<string, string | number | boolean | null>;
      splits: Array<Record<string, string | number | boolean | null>>;
      notes: string | null;
    }) => saveRunFn({ data: input }),
    onSuccess: () => {
      toast.success("Zakat run saved");
      queryClient.invalidateQueries({ queryKey: ["firm", firmId] });
      setResult(null);
      setAmounts({});
      setRunLabel("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (input: { runId: string }) => deleteRunFn({ data: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["firm", firmId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const owners = data?.owners ?? [];
  const splits: OwnerShare[] = result ? splitByOwners(result.zakatDue, owners) : [];

  const handlePrint = () => {
    if (!result || !firm) return;
    const ok = printZakatStatement({
      firmName: firm.name,
      businessType:
        BUSINESS_TYPES.find((t) => t.value === firm.business_type)?.label ?? firm.business_type,
      label: runLabel || `Run ${new Date().getFullYear()}`,
      date: new Date().toLocaleDateString(),
      currency: result.currency,
      calendar: result.calendar === "lunar" ? "Lunar (hijri)" : "Solar",
      nisabBasis: result.nisabBasis === "gold" ? "Gold" : "Silver",
      school: SCHOOLS.find((s) => s.value === firm.school)?.label ?? firm.school,
      lines: BUSINESS_FIELDS.filter((f) => Number(amounts[f.key]) > 0).map((f) => ({
        label: f.label,
        amount: Number(amounts[f.key]),
        kind: f.kind,
      })),
      zakatableAssets: result.zakatableAssets,
      deductibleLiabilities: result.deductibleLiabilities,
      netBase: result.netBase,
      nisabValue: result.nisabValue,
      aboveNisab: result.aboveNisab,
      rate: result.rate,
      zakatDue: result.zakatDue,
      splits,
    });
    if (!ok) toast.error("Allow pop-ups to download the statement.");
  };



  if (isLoading || !firm) {
    return (
      <AppShell>
        <div className="mx-auto h-full max-w-3xl overflow-y-auto px-4 py-8">
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto h-full max-w-3xl overflow-y-auto px-4 py-8">
        <Button variant="ghost" size="sm" onClick={onBack} className="mb-4">
          <ArrowLeft className="size-4" /> All firms
        </Button>

        <div className="flex items-center gap-3">
          <Building2 className="size-6 text-primary" />
          <div>
            <h1 className="text-2xl font-semibold">{firm.name}</h1>
            <p className="text-sm text-muted-foreground">
              {BUSINESS_TYPES.find((t) => t.value === firm.business_type)?.label ?? firm.business_type}
              {" · "}
              {firm.currency} · {firm.calendar === "lunar" ? "Lunar" : "Solar"} ·{" "}
              {firm.nisab_basis === "gold" ? "Gold nisab" : "Silver nisab"}
            </p>
          </div>
        </div>

        <TeamCard firmId={firmId} members={data?.members ?? []} />
        <OwnersCard firmId={firmId} owners={data?.owners ?? []} />

        {/* Balance sheet */}
        <Card className="mt-6">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle>Balance sheet</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  Enter the amounts in {firm.currency}, or import them from your accounts. Fixed
                  assets (premises, machinery, vehicles) are excluded from zakat.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setShowImport(true)}>
                <FileSpreadsheet className="size-4" /> Import CSV / Excel
              </Button>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {BUSINESS_FIELDS.map((field) => (
              <div key={field.key} className="grid gap-1.5">
                <Label className="text-xs">
                  {field.label}
                  {field.kind === "liability" && (
                    <span className="ml-1 text-muted-foreground">(deducted)</span>
                  )}
                </Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  value={amounts[field.key] ?? ""}
                  onChange={(e) =>
                    setAmounts({ ...amounts, [field.key]: e.target.value })
                  }
                  placeholder="0"
                />
                <p className="text-[11px] text-muted-foreground">{field.hint}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="mt-4 flex gap-2">
          <Button onClick={handleCalculate} disabled={!firm}>
            Calculate zakat
          </Button>
          {result && (
            <>
              <Input
                value={runLabel}
                onChange={(e) => setRunLabel(e.target.value)}
                placeholder="Run label (e.g. 2026 hawl)"
                className="max-w-xs"
              />
              <Button
                variant="outline"
                disabled={saveMutation.isPending}
                onClick={() => {
                  if (!result) return;
                  saveMutation.mutate({
                    firmId,
                    label: runLabel || `Run ${new Date().getFullYear()}`,
                    periodStart: firm.hawl_start,
                    periodEnd: null,
                    calendar: firm.calendar as "lunar" | "solar",
                    nisabBasis: firm.nisab_basis as "gold" | "silver",
                    currency: firm.currency,
                    inputs: Object.fromEntries(
                      Object.entries(amounts).map(([k, v]) => [k, v === "" ? null : Number(v)]),
                    ),
                    result: {
                      zakatableAssets: result.zakatableAssets,
                      deductibleLiabilities: result.deductibleLiabilities,
                      netBase: result.netBase,
                      nisabValue: result.nisabValue,
                      aboveNisab: result.aboveNisab,
                      rate: result.rate,
                      zakatDue: result.zakatDue,
                    },
                    splits: splits.map((s) => ({
                      name: s.name,
                      sharePercent: s.sharePercent,
                      amount: s.amount,
                    })),
                    notes: null,
                  });
                }}
              >
                <Save className="size-4" /> Save run
              </Button>
              <Button variant="outline" onClick={handlePrint}>
                <Printer className="size-4" /> Statement
              </Button>
            </>
          )}
        </div>

        {/* Result */}
        {result && (
          <Card className="mt-4 border-primary/30">
            <CardHeader>
              <CardTitle>Zakat result</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-2 text-sm">
                {result.counted.map((c) => (
                  <div key={c.label} className="flex justify-between">
                    <span className="text-muted-foreground">{c.label}</span>
                    <span>{formatMoney(c.counted, result.currency)}</span>
                  </div>
                ))}
                {result.excluded.length > 0 && (
                  <>
                    <Separator className="my-2" />
                    <p className="text-xs font-medium text-muted-foreground">Excluded</p>
                    {result.excluded.map((e) => (
                      <div key={e.label} className="flex justify-between text-xs">
                        <span className="text-muted-foreground">
                          {e.label} — <span className="italic">{e.reason}</span>
                        </span>
                        <span>{formatMoney(e.amount, result.currency)}</span>
                      </div>
                    ))}
                  </>
                )}
              </div>
              <Separator />
              <div className="flex justify-between text-sm">
                <span className="font-medium">Zakatable assets</span>
                <span>{formatMoney(result.zakatableAssets, result.currency)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="font-medium">Deductible liabilities</span>
                <span>−{formatMoney(result.deductibleLiabilities, result.currency)}</span>
              </div>
              <Separator />
              <div className="flex justify-between text-base font-semibold">
                <span>Net zakatable base</span>
                <span>{formatMoney(result.netBase, result.currency)}</span>
              </div>
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>
                  Nisab ({result.nisabBasis}, {result.calendar === "lunar" ? "2.5%" : "2.577%"})
                </span>
                <span>{formatMoney(result.nisabValue, result.currency)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Above nisab?</span>
                <span>{result.aboveNisab ? "Yes" : "No — no zakat due"}</span>
              </div>
              {result.aboveNisab && (
                <div className="mt-2 flex justify-between rounded-lg bg-primary/10 px-4 py-3 text-lg font-bold text-primary">
                  <span>Zakat due</span>
                  <span>{formatMoney(result.zakatDue, result.currency)}</span>
                </div>
              )}
              {result.aboveNisab && splits.length > 0 && (
                <div className="space-y-1 pt-2">
                  <Separator className="mb-2" />
                  <p className="text-xs font-medium text-muted-foreground">Per-owner split</p>
                  {splits.map((s) => (
                    <div key={s.name} className="flex justify-between text-sm">
                      <span className="text-muted-foreground">
                        {s.name} — {s.sharePercent}%
                      </span>
                      <span>{formatMoney(s.amount, result.currency)}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Past runs */}
        {data && data.runs.length > 0 && (
          <Card className="mt-6">
            <CardHeader>
              <CardTitle className="text-sm">Saved runs</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {data.runs.map((run) => (
                <div
                  key={run.id}
                  className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-medium">{run.label}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {new Date(run.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant="secondary">
                      {formatMoney(
                        (run.result as { zakatDue?: number }).zakatDue ?? 0,
                        run.currency,
                      )}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label="Print statement"
                      onClick={() => printSavedRun(firm, run)}
                    >
                      <Printer className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      onClick={() => deleteMutation.mutate({ runId: run.id })}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>

      <LedgerImportDialog
        open={showImport}
        onOpenChange={setShowImport}
        currency={firm.currency}
        onApply={applyImport}
      />
    </AppShell>
  );
}

/* ------------------------------ Team ------------------------------ */

function TeamCard({ firmId, members }: { firmId: string; members: FirmMember[] }) {
  const inviteFn = useServerFn(inviteMember);
  const removeFn = useServerFn(removeMember);
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("accountant");

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["firm", firmId] });

  const invite = useMutation({
    mutationFn: (input: { firmId: string; email: string; role: string }) =>
      inviteFn({ data: input }),
    onSuccess: () => {
      toast.success("Invitation added");
      setEmail("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (input: { memberId: string }) => removeFn({ data: input }),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle className="text-sm">Team</CardTitle>
        <p className="text-xs text-muted-foreground">
          Invite an accountant to enter figures, or a reviewer with read-only access.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <Badge key={m.id} variant="secondary" className="gap-1.5">
              {m.email} — {m.role}
              {m.status === "invited" && (
                <span className="text-[10px] uppercase opacity-70">invited</span>
              )}
              {m.role !== "owner" && (
                <button
                  type="button"
                  aria-label={`Remove ${m.email}`}
                  onClick={() => remove.mutate({ memberId: m.id })}
                  className="opacity-60 hover:opacity-100"
                >
                  <X className="size-3" />
                </button>
              )}
            </Badge>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="teammate@company.com"
            className="max-w-xs"
          />
          <Select value={role} onValueChange={setRole}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FIRM_ROLES.filter((r) => r.value !== "owner").map((r) => (
                <SelectItem key={r.value} value={r.value}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            disabled={!email.includes("@") || invite.isPending}
            onClick={() => invite.mutate({ firmId, email, role })}
          >
            <UserPlus className="size-4" /> Invite
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/* ---------------------------- Cap table ---------------------------- */

type OwnerRow = { name: string; sharePercent: string };

function OwnersCard({ firmId, owners }: { firmId: string; owners: FirmOwner[] }) {
  const saveOwnersFn = useServerFn(saveOwners);
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<OwnerRow[] | null>(null);

  const current: OwnerRow[] =
    rows ??
    (owners.length
      ? owners.map((o) => ({ name: o.name, sharePercent: String(o.share_percent) }))
      : [{ name: "", sharePercent: "" }]);

  const total = current.reduce((a, r) => a + (Number(r.sharePercent) || 0), 0);

  const save = useMutation({
    mutationFn: (input: {
      firmId: string;
      owners: { name: string; sharePercent: number }[];
    }) => saveOwnersFn({ data: input }),
    onSuccess: () => {
      toast.success("Ownership saved");
      setRows(null);
      queryClient.invalidateQueries({ queryKey: ["firm", firmId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const update = (i: number, patch: Partial<OwnerRow>) =>
    setRows(current.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle className="text-sm">Ownership</CardTitle>
        <p className="text-xs text-muted-foreground">
          Zakat on trade wealth is owed by the owners personally, so the amount due is split by share.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {current.map((row, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input
              value={row.name}
              onChange={(e) => update(i, { name: e.target.value })}
              placeholder="Owner name"
            />
            <Input
              type="number"
              inputMode="decimal"
              value={row.sharePercent}
              onChange={(e) => update(i, { sharePercent: e.target.value })}
              placeholder="%"
              className="w-24"
            />
            <Button
              variant="ghost"
              size="icon"
              className="size-8 shrink-0"
              aria-label="Remove owner"
              onClick={() => setRows(current.filter((_, idx) => idx !== i))}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setRows([...current, { name: "", sharePercent: "" }])}
          >
            <Plus className="size-4" /> Add owner
          </Button>
          <span
            className={
              total > 100 ? "text-xs text-destructive" : "text-xs text-muted-foreground"
            }
          >
            Total {total}%
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={save.isPending}
            onClick={() =>
              save.mutate({
                firmId,
                owners: current
                  .filter((r) => r.name.trim())
                  .map((r) => ({ name: r.name, sharePercent: Number(r.sharePercent) || 0 })),
              })
            }
          >
            <Save className="size-4" /> Save ownership
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

/* ------------------- Statement for a saved run ------------------- */

function printSavedRun(firm: Firm, run: ZakatRun) {
  const res = run.result as Record<string, number | boolean | string | null>;
  const inputs = run.inputs as Record<string, number | string | null>;
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const ok = printZakatStatement({
    firmName: firm.name,
    businessType:
      BUSINESS_TYPES.find((t) => t.value === firm.business_type)?.label ?? firm.business_type,
    label: run.label,
    date: new Date(run.created_at).toLocaleDateString(),
    currency: run.currency,
    calendar: run.calendar === "lunar" ? "Lunar (hijri)" : "Solar",
    nisabBasis: run.nisab_basis === "gold" ? "Gold" : "Silver",
    school: SCHOOLS.find((s) => s.value === firm.school)?.label ?? firm.school,
    lines: BUSINESS_FIELDS.filter((f) => num(inputs[f.key]) > 0).map((f) => ({
      label: f.label,
      amount: num(inputs[f.key]),
      kind: f.kind,
    })),
    zakatableAssets: num(res["zakatableAssets"]),
    deductibleLiabilities: num(res["deductibleLiabilities"]),
    netBase: num(res["netBase"]),
    nisabValue: num(res["nisabValue"]),
    aboveNisab: Boolean(res["aboveNisab"]),
    rate: num(res["rate"]),
    zakatDue: num(res["zakatDue"]),
    splits: (run.splits as Array<Record<string, string | number | boolean | null>>).map((s) => ({
      name: String(s["name"] ?? ""),
      sharePercent: num(s["sharePercent"]),
      amount: num(s["amount"]),
    })),
  });
  if (!ok) toast.error("Allow pop-ups to download the statement.");
}

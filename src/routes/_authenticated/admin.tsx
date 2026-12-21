import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, RefreshCw, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { useRealtime } from "@/hooks/useRealtime";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  addAdminEmail,
  clearApiKey,
  deleteCouncilRequest,
  getApiKeyStatus,
  listCouncilRequests,
  saveApiKey,
  testApiKey,
  updateCouncilRequest,
  deleteBook,
  getLibraryStats,
  indexNextBatch,
  listAdminEmails,
  listBooks,
  reindexBook,
  updateZakatSetting,
  uploadBook,
} from "@/lib/admin.functions";
import { COUNCIL_STATUSES, councilStatusLabel } from "@/lib/council.functions";
import { SCHOOLS, TOPICS, schoolLabel } from "@/lib/fiqh-options";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Admin & library — FiqhGPT" },
      {
        name: "description",
        content: "Upload Arabic kithabs, index them and manage zakat rates for FiqhGPT.",
      },
      { property: "og:title", content: "Admin & library — FiqhGPT" },
      {
        property: "og:description",
        content: "Upload and index the reference texts FiqhGPT answers from.",
      },
    ],
  }),
  component: Admin,
});

function Admin() {
  return (
    <AppShell>
      <div className="h-full overflow-y-auto">
        <div className="mx-auto max-w-4xl px-4 py-8">
          <div className="flex items-baseline justify-between gap-3">
            <h1 className="text-2xl font-semibold">Admin &amp; library</h1>
            <Link to="/" className="text-sm font-medium text-primary underline">
              Back to chat
            </Link>
          </div>

          <Tabs defaultValue="council" className="mt-6">
            <TabsList className="flex flex-wrap">
              <TabsTrigger value="council">Mas'ala council</TabsTrigger>
              <TabsTrigger value="upload">Add a kithab</TabsTrigger>
              <TabsTrigger value="books">Library</TabsTrigger>
              <TabsTrigger value="keys">API keys</TabsTrigger>
              <TabsTrigger value="settings">Zakat rates</TabsTrigger>
              <TabsTrigger value="admins">Administrators</TabsTrigger>
            </TabsList>
            <TabsContent value="council" className="mt-5">
              <CouncilPanel />
            </TabsContent>
            <TabsContent value="upload" className="mt-5">
              <UploadPanel />
            </TabsContent>
            <TabsContent value="books" className="mt-5">
              <BooksPanel />
            </TabsContent>
            <TabsContent value="keys" className="mt-5">
              <KeysPanel />
            </TabsContent>
            <TabsContent value="settings" className="mt-5">
              <SettingsPanel />
            </TabsContent>
            <TabsContent value="admins" className="mt-5">
              <AdminsPanel />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </AppShell>
  );
}

function UploadPanel() {
  const upload = useServerFn(uploadBook);
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [school, setSchool] = useState("shafii");
  const [topic, setTopic] = useState("general");

  return (
    <form
      className="space-y-4 rounded-2xl border border-border p-5"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const body = new FormData(form);
        body.set("school", school);
        body.set("topic", topic);
        setBusy(true);
        try {
          const result = await upload({ data: body });
          toast.success(
            `Added the book with ${result.passages} passages. Now index it from the Library tab.`,
          );
          form.reset();
          await queryClient.invalidateQueries({ queryKey: ["admin-books"] });
        } catch (error) {
          toast.error((error as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="text-sm text-muted-foreground">
        Upload a PDF, EPUB, Word or plain-text file. Arabic text is kept as it is; the passages
        become the references the answers quote from.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="book-file">File (PDF, EPUB, DOCX or TXT, up to 25 MB)</Label>
          <Input
            id="book-file"
            name="file"
            type="file"
            accept=".pdf,.epub,.txt,.md,.docx"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="book-title">Title</Label>
          <Input id="book-title" name="title" placeholder="Minhaj al-Talibin" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="book-title-ar">Title in Arabic</Label>
          <Input id="book-title-ar" name="title_arabic" dir="rtl" placeholder="منهاج الطالبين" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="book-author">Author</Label>
          <Input id="book-author" name="author" placeholder="al-Nawawi" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="book-school">School</Label>
          <select
            id="book-school"
            value={school}
            onChange={(e) => setSchool(e.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {SCHOOLS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="book-topic">Topic</Label>
          <select
            id="book-topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {TOPICS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="book-notes">Notes (optional)</Label>
        <Textarea id="book-notes" name="notes" rows={2} placeholder="Edition, volume, remarks…" />
      </div>

      <Button type="submit" disabled={busy}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
        {busy ? "Reading the file…" : "Add kithab"}
      </Button>
    </form>
  );
}

function BooksPanel() {
  const fetchBooks = useServerFn(listBooks);
  const indexBatch = useServerFn(indexNextBatch);
  const reindex = useServerFn(reindexBook);
  const remove = useServerFn(deleteBook);
  const queryClient = useQueryClient();
  const [indexing, setIndexing] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-books"],
    queryFn: () => fetchBooks(),
  });

  useRealtime("admin-books", ["books"], () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-books"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
  });

  const runIndexing = async (bookId: string, total: number) => {
    setIndexing(bookId);
    setProgress({ done: 0, total });
    try {
      let stalls = 0;
      let finished = false;
      for (let guard = 0; guard < 1000; guard += 1) {
        const step = await indexBatch({ data: { bookId, limit: 100 } });
        setProgress({ done: total - step.remaining, total });
        if (step.done) {
          finished = true;
          break;
        }
        if (step.embedded === 0) {
          stalls += 1;
          if (stalls > 3) break;
          // Brief backoff only when every configured API key is temporarily rate-limited.
          await new Promise((resolve) => setTimeout(resolve, 4_000 * stalls));
        } else {
          stalls = 0;
        }
      }
      if (finished) {
        toast.success("Indexing finished — this book can now be quoted in answers.");
      } else {
        toast.warning(
          "The AI service is busy, so indexing paused part-way. Press “Index now” again in a moment to continue where it stopped.",
        );
      }
      await queryClient.invalidateQueries({ queryKey: ["admin-books"] });
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setIndexing(null);
      setProgress(null);
    }
  };

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading the library…</p>;
  if (!data || data.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        No books yet. Add your first kithab from the other tab.
      </p>
    );

  return (
    <ul className="space-y-3">
      {data.map((book) => (
        <li key={book.id} className="rounded-2xl border border-border p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium">{book.title}</p>
              {book.title_arabic ? (
                <p dir="rtl" className="text-sm text-muted-foreground">
                  {book.title_arabic}
                </p>
              ) : null}
              <p className="mt-1 text-xs text-muted-foreground">
                {schoolLabel(book.school)} · {book.topic} · {book.passage_count} passages ·{" "}
                <span
                  className={
                    book.status === "ready"
                      ? "text-primary"
                      : book.status === "error"
                        ? "text-destructive"
                        : ""
                  }
                >
                  {book.status}
                </span>
              </p>
              {book.status_message ? (
                <p className="mt-1 text-xs text-muted-foreground">{book.status_message}</p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                size="sm"
                disabled={indexing !== null}
                onClick={() => runIndexing(book.id, book.passage_count)}
              >
                {indexing === book.id ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                {book.status === "ready" ? "Re-check index" : "Index now"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={indexing !== null}
                onClick={async () => {
                  await reindex({ data: { bookId: book.id } });
                  await queryClient.invalidateQueries({ queryKey: ["admin-books"] });
                  toast.success("Cleared the index. Press “Index now” to rebuild it.");
                }}
              >
                Rebuild
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Delete ${book.title}`}
                disabled={indexing !== null}
                onClick={async () => {
                  if (!window.confirm(`Delete “${book.title}” and all its passages?`)) return;
                  try {
                    await remove({ data: { bookId: book.id } });
                    await queryClient.invalidateQueries({ queryKey: ["admin-books"] });
                  } catch (error) {
                    toast.error((error as Error).message);
                  }
                }}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </div>
          {indexing === book.id && progress ? (
            <div className="mt-3 space-y-1">
              <Progress value={progress.total > 0 ? (progress.done / progress.total) * 100 : 0} />
              <p className="text-xs text-muted-foreground">
                {progress.done} of {progress.total} passages indexed — keep this page open.
              </p>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function SettingsPanel() {
  const fetchStats = useServerFn(getLibraryStats);
  const saveSetting = useServerFn(updateZakatSetting);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => fetchStats(),
  });

  useRealtime("admin-stats", ["zakat_settings", "usage_events", "books"], () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
  });

  const save = useMutation({
    mutationFn: (input: { key: string; value: number }) => saveSetting({ data: input }),
    onSuccess: async () => {
      toast.success("Saved.");
      await queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Books" value={data.books} />
        <Stat label="Passages" value={data.passages} />
        <Stat label="Indexed passages" value={data.indexed} />
      </div>

      <div className="space-y-3 rounded-2xl border border-border p-5">
        <p className="text-sm text-muted-foreground">
          These rates are used by the zakat calculations. Update them as prices change.
        </p>
        {data.settings.map((setting) => (
          <form
            key={setting.key}
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const input = new FormData(event.currentTarget).get("value");
              save.mutate({ key: setting.key, value: Number(input) });
            }}
          >
            <div className="min-w-[220px] flex-1 space-y-1.5">
              <Label htmlFor={`set-${setting.key}`}>{setting.label ?? setting.key}</Label>
              <Input
                id={`set-${setting.key}`}
                name="value"
                type="number"
                step="any"
                defaultValue={setting.value}
              />
            </div>
            <span className="pb-2 text-xs text-muted-foreground">{setting.unit ?? ""}</span>
            <Button type="submit" variant="outline" size="sm" disabled={save.isPending}>
              Save
            </Button>
          </form>
        ))}
      </div>

      <div className="rounded-2xl border border-border p-5">
        <h2 className="text-sm font-semibold">Recent questions</h2>
        {data.usage.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Nothing asked yet.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {data.usage.map((event) => (
              <li key={event.id} className="border-b border-border pb-2 last:border-0">
                <span className="mr-2 text-[10px] uppercase tracking-wide text-muted-foreground">
                  {event.mode}
                  {event.school ? ` · ${event.school}` : ""}
                </span>
                {event.question ?? "—"}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function AdminsPanel() {
  const fetchEmails = useServerFn(listAdminEmails);
  const addEmail = useServerFn(addAdminEmail);
  const queryClient = useQueryClient();

  const { data } = useQuery({ queryKey: ["admin-emails"], queryFn: () => fetchEmails() });

  return (
    <div className="space-y-4 rounded-2xl border border-border p-5">
      <p className="text-sm text-muted-foreground">
        Anyone who signs in with one of these email addresses gets admin access.
      </p>
      <ul className="space-y-1 text-sm">
        {(data ?? []).map((row) => (
          <li key={row.email}>{row.email}</li>
        ))}
      </ul>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const email = String(new FormData(form).get("email") ?? "");
          try {
            await addEmail({ data: { email } });
            form.reset();
            await queryClient.invalidateQueries({ queryKey: ["admin-emails"] });
            toast.success("Administrator added.");
          } catch (error) {
            toast.error((error as Error).message);
          }
        }}
      >
        <div className="min-w-[240px] flex-1 space-y-1.5">
          <Label htmlFor="admin-email">Add an administrator</Label>
          <Input
            id="admin-email"
            name="email"
            type="email"
            placeholder="you@example.com"
            required
          />
        </div>
        <Button type="submit" variant="outline" size="sm">
          Add
        </Button>
      </form>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-border p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function CouncilPanel() {
  const fetchRequests = useServerFn(listCouncilRequests);
  const update = useServerFn(updateCouncilRequest);
  const remove = useServerFn(deleteCouncilRequest);
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-council"],
    queryFn: () => fetchRequests(),
  });

  useRealtime("admin-council", ["council_requests"], () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-council"] });
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-council"] });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading the questions…</p>;
  if (error)
    return (
      <p className="text-sm text-destructive">
        The council questions could not be loaded. Please refresh the page.
      </p>
    );
  if (!data || data.length === 0)
    return (
      <p className="text-sm text-muted-foreground">
        No one has written to the council yet. Questions people send from the “Connect mas'ala
        council” page appear here.
      </p>
    );

  return (
    <ul className="space-y-3">
      {data.map((row) => (
        <li key={row.id} className="rounded-2xl border border-border p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-medium">{row.title}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {row.name} · {row.email} · {schoolLabel(row.school)} ·{" "}
                {new Date(row.created_at).toLocaleString()}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Status"
                value={row.status}
                onChange={async (event) => {
                  try {
                    await update({ data: { id: row.id, status: event.target.value } });
                    await refresh();
                  } catch (err) {
                    toast.error((err as Error).message);
                  }
                }}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                {COUNCIL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {councilStatusLabel(s)}
                  </option>
                ))}
              </select>
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Delete ${row.title}`}
                onClick={async () => {
                  if (!window.confirm("Delete this question?")) return;
                  try {
                    await remove({ data: { id: row.id } });
                    await refresh();
                  } catch (err) {
                    toast.error((err as Error).message);
                  }
                }}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          </div>

          <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">{row.content}</p>

          <form
            className="mt-3 space-y-2"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const reply = String(new FormData(form).get("reply") ?? "");
              try {
                await update({ data: { id: row.id, reply, status: "answered" } });
                await refresh();
                toast.success("Reply sent to the questioner.");
              } catch (err) {
                toast.error((err as Error).message);
              }
            }}
          >
            <Label htmlFor={`reply-${row.id}`}>Council reply</Label>
            <Textarea
              id={`reply-${row.id}`}
              name="reply"
              rows={3}
              defaultValue={row.reply ?? ""}
              placeholder="Write the ruling for this person…"
            />
            <Button type="submit" size="sm" variant="outline">
              Save reply and mark answered
            </Button>
          </form>
        </li>
      ))}
    </ul>
  );
}

function KeysPanel() {
  const fetchStatus = useServerFn(getApiKeyStatus);
  const save = useServerFn(saveApiKey);
  const clear = useServerFn(clearApiKey);
  const test = useServerFn(testApiKey);
  const queryClient = useQueryClient();
  const [testingSlot, setTestingSlot] = useState<number | "all" | null>(null);
  const [extraSlots, setExtraSlots] = useState<number[]>([]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-keys"],
    queryFn: () => fetchStatus(),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (error)
    return (
      <p className="text-sm text-destructive">
        The key settings could not be loaded. Please refresh the page.
      </p>
    );

  const serverSlots = data ?? [];
  const serverSlotSet = new Set(serverSlots.map((r) => r.slot));
  const pendingExtras = extraSlots
    .filter((slot) => !serverSlotSet.has(slot))
    .map((slot) => ({
      slot,
      provider: "openrouter" as const,
      label: `API Key ${slot}`,
      model: "",
      enabled: true,
      configured: false,
      source: "none" as const,
      preview: null,
    }));
  const allSlots = [...serverSlots, ...pendingExtras].sort((a, b) => a.slot - b.slot);

  function addSlot() {
    const maxSlot = allSlots.reduce((max, item) => Math.max(max, item.slot), 0);
    const nextSlot = maxSlot + 1;
    if (nextSlot > 100) {
      toast.error("Maximum of 100 API key slots reached.");
      return;
    }
    setExtraSlots((prev) => (prev.includes(nextSlot) ? prev : [...prev, nextSlot]));
    toast.success(`Slot ${nextSlot} added. Paste your API key and press Save.`);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Add as many OpenRouter or Google Gemini API keys as you need in priority order. If Slot 1
          runs out of quota, errors out, or goes down, FiqhGPT automatically fails over through
          every enabled slot (Slot 1 → Slot 2 → Slot 3 → …) for chat, embeddings, vision, and voice
          dictation.
        </p>
        <Button type="button" size="sm" onClick={addSlot} className="shrink-0 gap-1.5">
          <Plus className="size-4" />
          Add API key
        </Button>
      </div>

      {allSlots.map((row) => (
        <KeySlotCard
          key={row.slot}
          row={row}
          isExtra={extraSlots.includes(row.slot) && row.source === "none"}
          testing={testingSlot === row.slot}
          onSave={async (payload) => {
            await save({ data: payload });
            setExtraSlots((prev) => prev.filter((s) => s !== row.slot));
            await queryClient.invalidateQueries({ queryKey: ["admin-keys"] });
            toast.success(`Slot ${row.slot} saved.`);
          }}
          onClear={async () => {
            if (row.source === "none") {
              setExtraSlots((prev) => prev.filter((s) => s !== row.slot));
              toast.success(`Slot ${row.slot} removed.`);
              return;
            }
            await clear({ data: { slot: row.slot } });
            setExtraSlots((prev) => prev.filter((s) => s !== row.slot));
            await queryClient.invalidateQueries({ queryKey: ["admin-keys"] });
            toast.success(`Slot ${row.slot} removed.`);
          }}
          onTest={async () => {
            setTestingSlot(row.slot);
            try {
              const result = await test({ data: { slot: row.slot } });
              if (result.ok) toast.success(result.message);
              else toast.error(result.message);
            } catch (err) {
              toast.error((err as Error).message);
            } finally {
              setTestingSlot(null);
            }
          }}
        />
      ))}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={addSlot} className="gap-1.5">
          <Plus className="size-4" />
          Add API key
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={testingSlot !== null}
          onClick={async () => {
            setTestingSlot("all");
            try {
              const result = await test({ data: {} });
              if (result.ok) toast.success(result.message);
              else toast.error(result.message);
            } catch (err) {
              toast.error((err as Error).message);
            } finally {
              setTestingSlot(null);
            }
          }}
        >
          {testingSlot === "all" ? <Loader2 className="size-4 animate-spin" /> : null}
          Test failover chain
        </Button>
      </div>
    </div>
  );
}

function KeySlotCard({
  row,
  isExtra,
  testing,
  onSave,
  onClear,
  onTest,
}: {
  row: {
    slot: number;
    provider: "openrouter" | "gemini";
    label: string;
    model: string;
    enabled: boolean;
    configured: boolean;
    source: "panel" | "environment" | "none";
    preview: string | null;
  };
  isExtra?: boolean;
  testing: boolean;
  onSave: (payload: {
    slot: number;
    provider: "openrouter" | "gemini";
    apiKey?: string;
    model?: string;
    label?: string;
    enabled?: boolean;
  }) => Promise<void>;
  onClear: () => Promise<void>;
  onTest: () => Promise<void>;
}) {
  const [provider, setProvider] = useState<"openrouter" | "gemini">(row.provider);
  const [label, setLabel] = useState(row.label);
  const [model, setModel] = useState(row.model);
  const [apiKey, setApiKey] = useState("");
  const [enabled, setEnabled] = useState(row.enabled);
  const [saving, setSaving] = useState(false);

  return (
    <form
      autoComplete="off"
      className="space-y-3 rounded-2xl border border-border p-5"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaving(true);
        try {
          await onSave({
            slot: row.slot,
            provider,
            ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
            model: model.trim(),
            label: label.trim() || `API Key ${row.slot}`,
            enabled,
          });
          setApiKey("");
        } catch (err) {
          toast.error((err as Error).message);
        } finally {
          setSaving(false);
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium">
            Slot {row.slot}
          </span>
          <span className="text-sm font-medium">{row.label}</span>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="rounded border-border"
            />
            Enabled
          </label>
          <span className="text-xs text-muted-foreground">
            {row.source === "panel"
              ? `Saved: ${row.preview ?? ""}`
              : row.source === "environment"
                ? `Env fallback: ${row.preview ?? ""}`
                : "Not set"}
          </span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor={`provider-${row.slot}`}>Provider</Label>
          <select
            id={`provider-${row.slot}`}
            value={provider}
            onChange={(e) => setProvider(e.target.value as "openrouter" | "gemini")}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="openrouter">OpenRouter</option>
            <option value="gemini">Google Gemini</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`label-${row.slot}`}>Label (optional)</Label>
          <Input
            id={`label-${row.slot}`}
            name={`slot-label-${row.slot}`}
            autoComplete="off"
            data-1p-ignore="true"
            data-lpignore="true"
            data-form-type="other"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={`API Key ${row.slot}`}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`model-${row.slot}`}>Model override (optional)</Label>
          <Input
            id={`model-${row.slot}`}
            name={`slot-model-${row.slot}`}
            autoComplete="off"
            data-1p-ignore="true"
            data-lpignore="true"
            data-form-type="other"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder={provider === "openrouter" ? "google/gemini-3.8-flash" : "gemini-2.5-flash"}
          />
        </div>
      </div>

      <div className="space-y-1">
        <Label htmlFor={`key-${row.slot}`}>
          {provider === "openrouter" ? "OpenRouter API key" : "Google Gemini API key"}
        </Label>
        <Input
          id={`key-${row.slot}`}
          name={`slot-api-key-${row.slot}`}
          type="text"
          spellCheck={false}
          autoComplete="off"
          data-1p-ignore="true"
          data-lpignore="true"
          data-form-type="other"
          className="secret-key-input font-mono"
          value={apiKey}
          onChange={(e) => {
            const val = e.target.value;
            setApiKey(val);
            const trimmed = val.trim();
            if (trimmed.startsWith("sk-or-")) setProvider("openrouter");
            else if (trimmed.startsWith("AIza") || trimmed.startsWith("AQ.")) setProvider("gemini");
          }}
          placeholder={
            row.preview
              ? `Leave blank to keep ${row.preview}`
              : provider === "openrouter"
                ? "sk-or-v1-…"
                : "AIza… or AQ.…"
          }
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={saving}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : null}
          Save
        </Button>
        {row.source === "panel" ? (
          <>
            <Button type="button" size="sm" variant="outline" disabled={testing} onClick={onTest}>
              {testing ? <Loader2 className="size-4 animate-spin" /> : null}
              Test slot
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={async () => {
                try {
                  await onClear();
                } catch (err) {
                  toast.error((err as Error).message);
                }
              }}
            >
              Remove
            </Button>
          </>
        ) : isExtra ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={async () => {
              try {
                await onClear();
              } catch (err) {
                toast.error((err as Error).message);
              }
            }}
          >
            Remove
          </Button>
        ) : null}
      </div>
    </form>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Search, Send, X } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { useRealtime } from "@/hooks/useRealtime";
import {
  COUNCIL_STATUSES,
  councilStatusLabel,
  listMyCouncilRequests,
  submitCouncilRequest,
} from "@/lib/council.functions";
import { SCHOOLS } from "@/lib/fiqh-options";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/council")({
  head: () => ({
    meta: [
      { title: "My fatwa cases — FiqhGPT" },
      {
        name: "description",
        content:
          "Send your question to the human mas'ala council when the assistant cannot find a ruling, and search or filter your submitted cases.",
      },
      { property: "og:title", content: "My fatwa cases — FiqhGPT" },
      {
        property: "og:description",
        content: "Ask a scholar directly and track the reply to your question.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Council,
});

function Council() {
  const { user, loading } = useAuth();
  const [tab, setTab] = useState<"connect" | "questions">("connect");

  return (
    <AppShell>
      <div className="h-full overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-10">
          <h1 className="text-2xl font-semibold">My fatwa cases</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Send a question to a scholar when the uploaded kithabs do not settle it, or review and
            search your submitted questions.
          </p>

          {loading ? (
            <p className="mt-8 text-sm text-muted-foreground">Loading…</p>
          ) : user ? (
            <Tabs
              value={tab}
              onValueChange={(value) => setTab(value as "connect" | "questions")}
              className="mt-6"
            >
              <TabsList className="grid w-full max-w-sm grid-cols-2">
                <TabsTrigger value="connect">Connect mas&apos;ala</TabsTrigger>
                <TabsTrigger value="questions">Your questions</TabsTrigger>
              </TabsList>

              <TabsContent value="connect" className="mt-6">
                <RequestForm email={user.email ?? ""} onSubmitted={() => setTab("questions")} />
              </TabsContent>

              <TabsContent value="questions" className="mt-6">
                <MyRequests />
              </TabsContent>
            </Tabs>
          ) : (
            <div className="mt-8 rounded-2xl border border-border bg-card p-5 text-sm">
              <p>Please sign in so the council can reply to you and you can track your question.</p>
              <Link
                to="/auth"
                className="mt-3 inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
              >
                Sign in / create account
              </Link>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

function RequestForm({ email, onSubmitted }: { email: string; onSubmitted: () => void }) {
  const submit = useServerFn(submitCouncilRequest);
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [school, setSchool] = useState("shafii");

  return (
    <form
      className="space-y-4 rounded-2xl border border-border p-5"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const body = new FormData(form);
        setBusy(true);
        try {
          await submit({
            data: {
              name: String(body.get("name") ?? ""),
              email: String(body.get("email") ?? ""),
              title: String(body.get("title") ?? ""),
              content: String(body.get("content") ?? ""),
              school,
            },
          });
          form.reset();
          toast.success("Sent to the council. You can follow it in Your questions.");
          await queryClient.invalidateQueries({ queryKey: ["my-council"] });
          onSubmitted();
        } catch (error) {
          toast.error((error as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="c-name">Your name</Label>
          <Input id="c-name" name="name" required placeholder="Full name" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="c-email">Email</Label>
          <Input id="c-email" name="email" type="email" required defaultValue={email} />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="c-title">Title</Label>
        <Input id="c-title" name="title" required placeholder="A short summary of the question" />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="c-school">School of thought</Label>
        <select
          id="c-school"
          value={school}
          onChange={(event) => setSchool(event.target.value)}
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
        <Label htmlFor="c-content">Your question</Label>
        <Textarea
          id="c-content"
          name="content"
          rows={6}
          required
          placeholder="Describe the situation in full detail…"
        />
      </div>

      <Button type="submit" disabled={busy}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        {busy ? "Sending…" : "Submit to the council"}
      </Button>
    </form>
  );
}

type StatusFilter = "all" | (typeof COUNCIL_STATUSES)[number];
type SortOrder = "newest" | "oldest";

function MyRequests() {
  const fetchMine = useServerFn(listMyCouncilRequests);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");

  const { data, isLoading, error } = useQuery({
    queryKey: ["my-council"],
    queryFn: () => fetchMine(),
  });

  useRealtime("my-council", ["council_requests"], () => {
    void queryClient.invalidateQueries({ queryKey: ["my-council"] });
  });

  const filtered = useMemo(() => {
    const rows = data ?? [];
    const q = search.trim().toLowerCase();

    const matched = rows.filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (!q) return true;
      return [row.title, row.content, row.reply, row.council_name, row.location, row.id.slice(0, 8)]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q));
    });

    if (sortOrder === "oldest") {
      return [...matched].reverse();
    }
    return matched;
  }, [data, search, statusFilter, sortOrder]);

  const hasFilters = search.trim().length > 0 || statusFilter !== "all";

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by title, question, reply, or reference…"
              aria-label="Search your questions"
              className="pl-9 pr-8"
            />
            {search ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>

          <select
            aria-label="Sort questions"
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value as SortOrder)}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["all", ...COUNCIL_STATUSES] as const).map((status) => {
            const active = statusFilter === status;
            const label = status === "all" ? "All" : councilStatusLabel(status);
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="text-sm text-destructive">
          Your questions could not be loaded. Please refresh the page.
        </p>
      ) : !data || data.length === 0 ? (
        <p className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
          You have not sent anything to the council yet.
        </p>
      ) : filtered.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
          <span>No questions match your search or filter.</span>
          {hasFilters ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
              }}
            >
              Clear filters
            </Button>
          ) : null}
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((row) => (
            <li key={row.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="font-medium">{row.title}</p>
                <StatusPill status={row.status} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Sent {new Date(row.created_at).toLocaleDateString()} · reference{" "}
                {row.id.slice(0, 8)}
                {row.council_name ? ` · ${row.council_name}` : ""}
              </p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                {row.content}
              </p>
              {row.reply ? (
                <div className="mt-3 rounded-xl border border-primary/30 bg-surface p-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-primary">
                    Council reply
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{row.reply}</p>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={
        "rounded-full px-2.5 py-1 text-[11px] font-medium " +
        (status === "answered"
          ? "bg-primary/15 text-primary"
          : status === "closed"
            ? "bg-surface text-muted-foreground"
            : "bg-surface text-foreground")
      }
    >
      {councilStatusLabel(status)}
    </span>
  );
}

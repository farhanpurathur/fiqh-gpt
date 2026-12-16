import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { useRealtime } from "@/hooks/useRealtime";
import {
  councilStatusLabel,
  listMyCouncilRequests,
  submitCouncilRequest,
} from "@/lib/council.functions";
import { SCHOOLS } from "@/lib/fiqh-options";

export const Route = createFileRoute("/council")({
  head: () => ({
    meta: [
      { title: "Mas'ala council — FiqhGPT" },
      {
        name: "description",
        content:
          "Send your question to the human mas'ala council when the assistant cannot find a ruling, and follow its progress until a scholar replies.",
      },
      { property: "og:title", content: "Mas'ala council — FiqhGPT" },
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

  return (
    <AppShell>
      <div className="h-full overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-10">
          <h1 className="text-2xl font-semibold">Connect mas'ala council</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            When the assistant cannot find a ruling in the uploaded kithabs, send your question here.
            A scholar reads it and replies, and you can follow the progress on this page.
          </p>

          {loading ? (
            <p className="mt-8 text-sm text-muted-foreground">Loading…</p>
          ) : user ? (
            <>
              <RequestForm email={user.email ?? ""} />
              <MyRequests />
            </>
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

function RequestForm({ email }: { email: string }) {
  const submit = useServerFn(submitCouncilRequest);
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [school, setSchool] = useState("general");

  return (
    <form
      className="mt-8 space-y-4 rounded-2xl border border-border p-5"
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
          toast.success("Sent to the council. You can follow it below.");
          await queryClient.invalidateQueries({ queryKey: ["my-council"] });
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
        <Label htmlFor="c-school">School of thought (optional)</Label>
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

function MyRequests() {
  const fetchMine = useServerFn(listMyCouncilRequests);
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["my-council"],
    queryFn: () => fetchMine(),
  });

  useRealtime("my-council", ["council_requests"], () => {
    void queryClient.invalidateQueries({ queryKey: ["my-council"] });
  });

  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold">Your questions</h2>
      {isLoading ? (
        <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="mt-3 text-sm text-destructive">
          Your questions could not be loaded. Please refresh the page.
        </p>
      ) : !data || data.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          You have not sent anything to the council yet.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {data.map((row) => (
            <li key={row.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="font-medium">{row.title}</p>
                <StatusPill status={row.status} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Sent {new Date(row.created_at).toLocaleDateString()} · reference{" "}
                {row.id.slice(0, 8)}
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

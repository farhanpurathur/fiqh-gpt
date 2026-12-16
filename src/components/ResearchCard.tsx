import { BookOpen, ExternalLink, Loader2, Search } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { ResearchSource } from "@/lib/contemporary";

/**
 * Offered when a contemporary-fiqh (fiqh al-muasara) question finds no mas'ala
 * in the uploaded kithabs: the user may ask for academic research articles and
 * journals instead, each labelled with the manhaj it speaks from.
 */
export function ResearchCard({
  question,
  onDismiss,
}: {
  question: string;
  onDismiss: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ intro: string; sources: ResearchSource[] } | null>(null);

  async function fetchResearch() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/research", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const json = (await response.json()) as {
        error?: string;
        intro?: string;
        sources?: ResearchSource[];
      };
      if (!response.ok) throw new Error(json.error ?? "The research lookup failed.");
      if (!json.sources || json.sources.length === 0) {
        setError("No research article on this mas'ala could be found.");
        return;
      }
      setResult({ intro: json.intro ?? "", sources: json.sources });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The research lookup failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-primary/40 bg-card p-4">
      <div className="flex items-center gap-2">
        <BookOpen className="size-4 text-primary" />
        <h3 className="text-sm font-semibold">
          Contemporary fiqh — fiqh al-muasara (فقه المعاصرة)
        </h3>
      </div>

      {result ? (
        <div className="mt-2">
          {result.intro ? (
            <p className="text-[13px] text-muted-foreground">{result.intro}</p>
          ) : null}
          <ol className="mt-3 grid gap-2">
            {result.sources.map((source, index) => (
              <li key={index} className="rounded-xl border border-border bg-background p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[13.5px] font-medium">{source.title}</p>
                  <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">
                    {source.manhaj}
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  {[source.authors, source.venue, source.year].filter(Boolean).join(" · ")}
                </p>
                {source.note ? (
                  <p className="mt-1 text-[12.5px] text-muted-foreground">{source.note}</p>
                ) : null}
                {source.url ? (
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-medium text-primary hover:underline"
                  >
                    Open the article <ExternalLink className="size-3.5" />
                  </a>
                ) : null}
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[12px] text-muted-foreground">
            These are academic opinions, not a fatwa from this library. The manhaj label shows
            whose reasoning each paper follows.
          </p>
        </div>
      ) : (
        <>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            The uploaded kithabs hold no mas'ala on this modern question. Shall I look for research
            articles and journals on it, and say which manhaj (Sunni, Sufi, Salafi, Shia and so on)
            each one speaks from?
          </p>
          {error ? <p className="mt-2 text-[12.5px] text-destructive">{error}</p> : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void fetchResearch()} disabled={busy}>
              {busy ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <Search className="mr-2 size-4" />
              )}
              Yes, find 3 articles
            </Button>
            <Button size="sm" variant="ghost" onClick={onDismiss} disabled={busy}>
              No, thanks
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

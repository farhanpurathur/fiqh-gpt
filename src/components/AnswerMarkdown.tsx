import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { BookOpen, TriangleAlert } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const ARABIC = /[\u0600-\u06FF]/;

export type Citation = {
  n: number;
  book: string;
  author?: string | null;
  chapter?: string | null;
  page?: string | null;
  school?: string | null;
  topic?: string | null;
  text: string;
};

const CITATION_RE = /<!--citations:([A-Za-z0-9+/=]+)-->\s*/;

const SCHOOL_NAMES: Record<string, string> = {
  general: "General",
  shafii: "Shafi'i (الشافعي)",
  hanafi: "Hanafi (الحنفي)",
  maliki: "Maliki (المالكي)",
  hanbali: "Hanbali (الحنبلي)",
};

function decodeBase64(value: string): string {
  if (typeof atob === "function") {
    const binary = atob(value);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(value, "base64").toString("utf8");
}

/** Splits the embedded citation payload from the visible answer text. */
export function parseAnswer(raw: string): { body: string; citations: Citation[] } {
  const match = raw.match(CITATION_RE);
  if (!match) return { body: raw, citations: [] };
  let citations: Citation[] = [];
  try {
    citations = JSON.parse(decodeBase64(match[1]!)) as Citation[];
  } catch {
    citations = [];
  }
  return { body: raw.replace(CITATION_RE, ""), citations };
}

function hasArabic(node: unknown): boolean {
  if (typeof node === "string") return ARABIC.test(node);
  if (Array.isArray(node)) return node.some(hasArabic);
  if (node && typeof node === "object" && "props" in (node as Record<string, unknown>)) {
    return hasArabic((node as { props?: { children?: unknown } }).props?.children);
  }
  return false;
}

/** Turns bare [3] markers into links the renderer can catch. */
function linkifyCitations(text: string): string {
  return text.replace(/\[(\d{1,2})\](?!\()/g, (whole, n: string) =>
    whole.startsWith("[^") ? whole : `[${n}](#cite-${n})`,
  );
}

const OUTSIDE_RE = /^\s*\[\[\s*OUTSIDE[_ ]BOOKS\s*\]\]\s*:?[ \t]*(.*)\n?/i;

/** Pulls the model's "not fully from the uploaded books" flag off the top of the answer. */
export function parseOutsideFlag(text: string): { body: string; warning: string | null } {
  const match = text.match(OUTSIDE_RE);
  if (!match) return { body: text, warning: null };
  const note = (match[1] ?? "").trim().replace(/\s*[.;]$/, "");
  return {
    body: text.slice(match[0].length),
    warning: note || "Part of this answer is not from the uploaded reference books.",
  };
}

function OutsideBooksNotice({ note }: { note: string }) {
  return (
    <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-400/50 bg-amber-400/10 px-3 py-2 text-[13px] text-amber-700 dark:text-amber-300">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="leading-snug">
        <span className="font-semibold">Outside the reference books:</span> {note}
      </p>
    </div>
  );
}

export function AnswerMarkdown({ content }: { content: string }) {
  const { body: raw, citations } = useMemo(() => parseAnswer(content), [content]);
  const { body, warning } = useMemo(() => parseOutsideFlag(raw), [raw]);
  const [open, setOpen] = useState<Citation | null>(null);

  const byNumber = useMemo(() => {
    const map = new Map<number, Citation>();
    for (const c of citations) map.set(c.n, c);
    return map;
  }, [citations]);

  const prepared = useMemo(() => (citations.length ? linkifyCitations(body) : body), [body, citations]);

  return (
    <div className="answer text-[0.95rem] text-foreground">
      {warning ? <OutsideBooksNotice note={warning} /> : null}
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) =>
            hasArabic(children) && !String(children).match(/[a-zA-Z]{6,}/) ? (
              <p dir="auto" className="font-arabic text-[1.1em] leading-loose">
                {children}
              </p>
            ) : (
              <p>{children}</p>
            ),
          a: ({ href, children }) => {
            const cite = href?.startsWith("#cite-") ? byNumber.get(Number(href.slice(6))) : undefined;
            if (cite) {
              return (
                <button
                  type="button"
                  onClick={() => setOpen(cite)}
                  title={`${cite.book}${cite.page ? ` — page ${cite.page}` : ""}`}
                  className="mx-0.5 inline-flex min-w-5 items-center justify-center rounded-md border border-primary/40 bg-primary/10 px-1.5 align-baseline text-[0.72em] font-semibold text-primary no-underline transition-colors hover:bg-primary/20"
                >
                  {cite.n}
                </button>
              );
            }
            if (href?.startsWith("#cite-")) {
              return <span className="text-muted-foreground">{children}</span>;
            }
            return (
              <a href={href} target="_blank" rel="noreferrer noopener">
                {children}
              </a>
            );
          },
        }}
      >
        {prepared}
      </ReactMarkdown>

      <Dialog open={Boolean(open)} onOpenChange={(next) => !next && setOpen(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-start">
              <BookOpen className="size-4 shrink-0 text-primary" />
              <span>
                [{open?.n}] {open?.book}
              </span>
            </DialogTitle>
          </DialogHeader>

          {open ? (
            <div className="space-y-4">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-surface p-3 text-[13px] sm:grid-cols-3">
                <Detail label="Book" value={open.book} />
                <Detail label="Author" value={open.author} />
                <Detail label="Chapter" value={open.chapter} />
                <Detail label="Page" value={open.page} />
                <Detail
                  label="School"
                  value={open.school ? (SCHOOL_NAMES[open.school] ?? open.school) : null}
                />
                <Detail label="Topic" value={open.topic} />
              </dl>

              <div>
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Original text (النص)
                </p>
                <p
                  dir="rtl"
                  lang="ar"
                  className="whitespace-pre-wrap rounded-xl border border-border bg-card p-4 font-arabic text-[1.15rem] leading-loose"
                >
                  {open.text}
                </p>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="truncate text-foreground" title={value ?? undefined}>
        {value?.trim() ? value : "—"}
      </dd>
    </div>
  );
}

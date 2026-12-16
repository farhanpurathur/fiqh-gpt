import { createFileRoute } from "@tanstack/react-router";

import { AiError, completeText } from "@/lib/ai.server";
import type { ResearchSource } from "@/lib/contemporary";

/**
 * Contemporary fiqh (fiqh al-muasara) research lookup.
 *
 * When the uploaded kithabs hold no mas'ala for a modern question, the user can
 * ask for academic work instead. Sources come from OpenAlex (open scholarly
 * index, no key needed) and the model labels each one's school of thought
 * (manhaj) and relevance.
 */

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

type OpenAlexWork = {
  title?: string | null;
  display_name?: string | null;
  publication_year?: number | null;
  doi?: string | null;
  id?: string | null;
  authorships?: Array<{ author?: { display_name?: string | null } | null }> | null;
  primary_location?: {
    landing_page_url?: string | null;
    source?: { display_name?: string | null } | null;
  } | null;
};

async function searchOpenAlex(query: string): Promise<OpenAlexWork[]> {
  const url = new URL("https://api.openalex.org/works");
  url.searchParams.set("search", query);
  url.searchParams.set("per_page", "12");
  url.searchParams.set("sort", "relevance_score:desc");
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) {
    const body = await response.text();
    console.error(`OpenAlex search failed [${response.status}]: ${body}`);
    throw new Error("The research index could not be reached. Please try again.");
  }
  const json = (await response.json()) as { results?: OpenAlexWork[] };
  return json.results ?? [];
}

const SELECT_INSTRUCTION = `You are a research librarian for Islamic law (fiqh al-muasara).
From the CANDIDATES, pick the three most relevant to the user's question.
For each one state the manhaj / school of thought its author or journal represents:
"Sunni — Hanafi", "Sunni — Shafi'i", "Sunni — Maliki", "Sunni — Hanbali", "Salafi", "Sufi",
"Shia — Ja'fari", "Ibadi", "Academic / non-sectarian", or "Unclear" when it cannot be told.
Reply with JSON only, no code fences:
{"intro":"one sentence","sources":[{"title":"","authors":"","year":"","venue":"","url":"","manhaj":"","note":"one sentence on what it argues"}]}
Never invent a title, author or URL — copy them from the candidates.`;

export const Route = createFileRoute("/api/research")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: { question?: string };
        try {
          body = (await request.json()) as { question?: string };
        } catch {
          return jsonError("Invalid request body.", 400);
        }
        const question = (body.question ?? "").trim();
        if (!question) return jsonError("Please include the question.", 400);

        try {
          const works = await searchOpenAlex(`islamic law fiqh ${question}`);
          if (works.length === 0) {
            return new Response(JSON.stringify({ intro: "", sources: [] }), {
              headers: { "content-type": "application/json" },
            });
          }

          const candidates = works
            .map((work, index) => {
              const title = work.display_name ?? work.title ?? "Untitled";
              const authors = (work.authorships ?? [])
                .map((a) => a.author?.display_name)
                .filter(Boolean)
                .slice(0, 4)
                .join(", ");
              const venue = work.primary_location?.source?.display_name ?? "";
              const url =
                work.primary_location?.landing_page_url ??
                (work.doi ? `https://doi.org/${work.doi.replace("https://doi.org/", "")}` : work.id ?? "");
              return `${index + 1}. title: ${title} | authors: ${authors} | year: ${
                work.publication_year ?? ""
              } | venue: ${venue} | url: ${url}`;
            })
            .join("\n");

          const raw = await completeText([
            { role: "system", content: SELECT_INSTRUCTION },
            { role: "user", content: `QUESTION: ${question}\n\nCANDIDATES:\n${candidates}` },
          ]);
          const match = raw.match(/\{[\s\S]*\}/);
          if (!match) throw new Error("The research summary could not be read. Please try again.");
          const parsed = JSON.parse(match[0]) as {
            intro?: string;
            sources?: ResearchSource[];
          };
          const sources = (parsed.sources ?? []).slice(0, 3).map((s) => ({
            title: String(s.title ?? ""),
            authors: String(s.authors ?? ""),
            year: String(s.year ?? ""),
            venue: String(s.venue ?? ""),
            url: String(s.url ?? ""),
            manhaj: String(s.manhaj ?? "Unclear"),
            note: String(s.note ?? ""),
          }));

          return new Response(
            JSON.stringify({ intro: String(parsed.intro ?? ""), sources }),
            { headers: { "content-type": "application/json" } },
          );
        } catch (error) {
          if (error instanceof AiError) return jsonError(error.message, error.status);
          console.error("Research lookup failed", error);
          return jsonError(
            error instanceof Error ? error.message : "The research lookup failed.",
            500,
          );
        }
      },
    },
  },
});

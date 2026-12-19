/** Server-only retrieval over the uploaded Shafi'i kithabs. */
import { embedText } from "./ai.server";
import { publicDb } from "./db.server";
import type { Language, Mode, School } from "./fiqh-options";

export type { Language, Mode, School };

export const SCHOOL_LABELS: Record<School, { en: string; ar: string }> = {
  shafii: { en: "Shafi'i school", ar: "المذهب الشافعي" },
};

export type Passage = {
  id: string;
  book_id: string;
  book_title: string;
  book_author: string | null;
  school: string;
  topic: string;
  chapter: string | null;
  page_label: string | null;
  content: string;
  score: number;
};

function schoolFilter(): string[] {
  return ["shafii", "general"];
}

function topicFilter(mode: Mode): string[] {
  return [mode, "general"];
}

/** Hybrid (semantic + Arabic full-text) retrieval, filtered to Shafi'i texts, mode, and optional @-mentioned books. */
export async function retrievePassages(
  question: string,
  mode: Mode,
  _school: School = "shafii",
  limit = 10,
  bookIds?: string[],
): Promise<Passage[]> {
  const db = publicDb();
  let embedding: number[] | null = null;
  try {
    embedding = await embedText(question, "query");
  } catch (error) {
    console.error("Embedding for retrieval failed", error);
  }

  const cleanBookIds = (bookIds ?? []).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  const { data, error } = await db.rpc("match_book_passages", {
    query_embedding: (embedding ?? new Array(3072).fill(0)) as unknown as string,
    query_text: question,
    p_schools: schoolFilter(),
    p_topics: topicFilter(mode),
    match_count: limit,
    ...(cleanBookIds.length > 0 ? { p_book_ids: cleanBookIds } : {}),
  });

  if (error) {
    console.error("Passage retrieval failed", error);
    return [];
  }
  return (data ?? []) as unknown as Passage[];
}

export function formatContext(passages: Passage[], offset = 0): string {
  if (passages.length === 0) return "";
  return passages
    .map((p, index) => {
      const header = [
        `[${index + 1 + offset}] Book: ${p.book_title}`,
        p.book_author ? `Author: ${p.book_author}` : null,
        p.chapter ? `Chapter: ${p.chapter}` : null,
        p.page_label ? `Page: ${p.page_label}` : null,
        `School tag: ${p.school}`,
      ]
        .filter(Boolean)
        .join(" | ");
      return `${header}\nPassage (original text):\n${p.content}`;
    })
    .join("\n\n");
}

/**
 * Server-only personal-memory read/write and AI extraction helpers.
 *
 * Used by the raw /api/chat route (which sits outside the createServerFn auth
 * middleware) to personalize answers and to quietly learn durable facts from
 * the conversation after the user has opted in.
 */
import { completeText } from "@/lib/ai.server";
import { userDb } from "@/lib/user-db.server";

export type MemoryFactRow = {
  label: string;
  value: string;
  category: string | null;
};

/** Reads consent + facts for a verified user. Never throws. */
export async function loadMemory(userId: string, token: string): Promise<{
  enabled: boolean;
  facts: MemoryFactRow[];
}> {
  const db = userDb(token);
  const { data: profile } = await db
    .from("profiles")
    .select("memory_enabled")
    .eq("id", userId)
    .maybeSingle();
  const enabled = Boolean(profile?.memory_enabled);
  if (!enabled) return { enabled: false, facts: [] };

  const { data: rows } = await db
    .from("personal_memory")
    .select("label, value, category")
    .eq("user_id", userId);
  return { enabled, facts: (rows ?? []) as MemoryFactRow[] };
}

/** Renders the facts as a system block the model can personalize with. */
export function memoryBlock(facts: MemoryFactRow[]): string {
  if (facts.length === 0) return "";
  const lines = facts.map(
    (f) => `- ${f.label}: ${f.value}${f.category ? ` (category: ${f.category})` : ""}`,
  );
  return [
    "PERSONAL CONTEXT — durable facts the user previously shared about themselves.",
    "Use these to personalize the answer where genuinely relevant.",
    "Do not assume anything beyond them, do not list them back to the user, and do not treat one-off case details as durable.",
    ...lines,
  ].join("\n");
}

const EXTRACTION_INSTRUCTION = `You extract durable personal facts the user revealed that would help personalize future Islamic-jurisprudence answers.

Return strict JSON: {"facts":[{"label":"madhhab","value":"Shafi'i","category":"preference"}]}

Rules:
- Extract only stable, first-person personal context the user explicitly stated about themselves (for example: school of thought / madhhab, country or city, prayer habits, wudu/ablution state, fasting practice, marital or family status, health conditions affecting rulings, occupation).
- Never extract transient case details, one-off numbers, amounts of money, names of other people, or sensitive financial figures.
- Use a short snake_case label and a concise value.
- If nothing durable was shared, return {"facts":[]}.
Reply with JSON only — no prose, no code fences.`;

type ExtractedFact = { label: string; value: string; category?: string | null };

/** Asks the model to pull durable facts out of a finished exchange. */
export async function extractMemoryFacts(
  question: string,
  answer: string,
): Promise<ExtractedFact[]> {
  try {
    const raw = await completeText([
      { role: "system", content: EXTRACTION_INSTRUCTION },
      {
        role: "user",
        content: `User question:\n${question.slice(0, 2000)}\n\nAssistant answer:\n${answer.slice(0, 4000)}`,
      },
    ]);
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return [];
    const parsed = JSON.parse(match[0]) as { facts?: ExtractedFact[] };
    const facts = Array.isArray(parsed.facts) ? parsed.facts : [];
    return facts
      .filter(
        (f) =>
          f &&
          typeof f.label === "string" &&
          typeof f.value === "string" &&
          f.label.trim() &&
          f.value.trim(),
      )
      .map((f) => ({
        label: String(f.label).trim().slice(0, 80),
        value: String(f.value).trim().slice(0, 500),
        category: f.category ? String(f.category).slice(0, 40) : null,
      }));
  } catch (error) {
    console.error("Memory extraction failed", error);
    return [];
  }
}

const MAX_FACTS = 80;

/** Upserts extracted durable facts for the user (only when consent is on). */
export async function persistExtractedFacts(
  userId: string,
  token: string,
  conversationId: string | null,
  facts: ExtractedFact[],
): Promise<void> {
  if (facts.length === 0) return;
  const db = userDb(token);
  const rows = facts.slice(0, MAX_FACTS).map((f) => ({
    user_id: userId,
    label: f.label,
    value: f.value,
    category: f.category ?? null,
    conversation_id: conversationId ?? null,
  }));
  const { error } = await db
    .from("personal_memory")
    .upsert(rows, { onConflict: "user_id,label" });
  if (error) console.error("Memory persistence failed", error);
}

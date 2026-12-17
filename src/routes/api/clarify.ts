import { createFileRoute } from "@tanstack/react-router";

import { AiError, completeText } from "@/lib/ai.server";
import { normaliseSpec, type ClarifySpec } from "@/lib/clarify";
import { LANGUAGES, type Language } from "@/lib/fiqh-options";
import { SCHOOL_LABELS, type Mode, type School } from "@/lib/retrieval.server";

type Incoming = {
  mode?: Mode;
  school?: School;
  language?: Language;
  question?: string;
};

const MODES: Mode[] = ["fatwa", "faraid", "zakat"];
const SUPPORTED_LANGUAGES = LANGUAGES.map((l) => l.value);

const EMPTY: ClarifySpec = { needed: false, fields: [] };

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

const MODE_HINTS: Record<Mode, string> = {
  fatwa: `Typical missing facts: the madhhab-relevant circumstances of the act (e.g. for wiping over khuffayn: was the person in wudu when putting them on, are they resident or travelling, how long ago were they worn, do the socks cover the ankles and are they waterproof), intention, timing, the state of the person (menstruating, ill, travelling), and the exact object or transaction involved.`,
  faraid: `Typical missing facts: which relatives survived the deceased and how many of each (spouse, parents, sons, daughters, siblings, grandparents), the total estate value, debts, funeral costs and any bequest.`,
  zakat: `Typical missing facts: cash and bank balances, grams of gold and silver, trade goods, receivables, debts owed, whether a full lunar year has passed, nisab basis (gold or silver), and household size for zakat al-fitr.`,
};

const INSTRUCTION = `You are the clarification planner inside FiqhGPT, an Islamic jurisprudence assistant.

Given a user's question, decide whether a correct fiqh ruling genuinely depends on facts the user has NOT stated. If the question can be answered soundly as it stands, ask nothing.

Reply with JSON only (no prose, no code fences), in this shape:
{
  "needed": true | false,
  "title": "short card heading",
  "note": "one short sentence explaining why these details change the ruling",
  "fields": [
    {
      "id": "short_snake_case_id",
      "label": "The question put to the user, in plain English",
      "help": "optional one-line clarification",
      "type": "single" | "multi" | "number" | "text",
      "options": [{ "value": "yes", "label": "Yes", "hint": "optional short hint" }],
      "placeholder": "optional, for text/number",
      "unit": "optional, e.g. grams, hours, km",
      "optional": false
    }
  ]
}

Rules:
- At most 4 fields. Ask only what truly changes the ruling; never ask something already stated in the question.
- "single" and "multi" need 2-6 options. For yes/no facts the user may not recall, always include an "I don't remember" option.
- Use "number" for quantities (with a unit) and "text" only when no sensible option list exists.
- Write the questions in the user's own register: simple, concrete, no Arabic jargon without a gloss.
- If nothing is genuinely needed, reply exactly {"needed": false, "fields": []}.`;

export const Route = createFileRoute("/api/clarify")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: Incoming;
        try {
          body = (await request.json()) as Incoming;
        } catch {
          return json(EMPTY);
        }

        const question = (body.question ?? "").trim();
        if (!question) return json(EMPTY);

        const mode: Mode = MODES.includes(body.mode as Mode) ? (body.mode as Mode) : "fatwa";
        const school: School = "shafii";
        const language: Language = SUPPORTED_LANGUAGES.includes(body.language as Language)
          ? (body.language as Language)
          : "en";
        const targetLang = LANGUAGES.find((l) => l.value === language)?.promptName ?? "English";

        try {
          const raw = await completeText([
            { role: "system", content: INSTRUCTION },
            {
              role: "system",
              content: `MODE: ${mode}. SCHOOL: ${SCHOOL_LABELS[school].en} (${SCHOOL_LABELS[school].ar}). TARGET LANGUAGE: ${targetLang}.\nWrite every label, help text, and option in ${targetLang} even if the question is written in Arabic or English.\n${MODE_HINTS[mode]}`,
            },
            { role: "user", content: question },
          ]);
          const match = raw.match(/\{[\s\S]*\}/);
          if (!match) return json(EMPTY);
          return json(normaliseSpec(JSON.parse(match[0])));
        } catch (error) {
          if (!(error instanceof AiError)) console.error("Clarify failed", error);
          // Never block the answer because clarification planning failed.
          return json(EMPTY);
        }
      },
    },
  },
});

import { createFileRoute } from "@tanstack/react-router";

import { AiError, completeText, streamVisionAnswer } from "@/lib/ai.server";
import { LANGUAGES, type Language } from "@/lib/fiqh-options";
import { contextBlock, systemPrompt } from "@/lib/prompts.server";
import { formatContext, retrievePassages, type School } from "@/lib/retrieval.server";

type Incoming = {
  school?: School;
  language?: Language;
  bookIds?: string[];
  question?: string;
  image?: string; // data URL
};

const SUPPORTED_LANGUAGES = LANGUAGES.map((l) => l.value);

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const GUARD = `You decide whether a question about a photograph belongs to Islamic law (sharia / fiqh).
Allowed: rulings on purity, prayer, dress and 'awrah, food and drink (halal/haram ingredients, slaughter, alcohol, gelatin),
finance and contracts, riba, images and statues, jewellery (gold/silver for men), mosques, qibla, animals, amulets and
superstition, wudu and khuff, zakat items, inheritance documents, and anything else asked "is this permissible / what does
Islam say about this".
Not allowed: general knowledge, identification for its own sake, translation, medical or legal advice, homework, coding,
politics, gossip, or anything with no sharia angle.
Reply with exactly one word: ALLOW or REJECT.`;

/** Splits a data URL into its mime type and raw base64 payload. */
function parseDataUrl(url: string): { mimeType: string; data: string } | null {
  const match = /^data:([^;,]+);base64,(.+)$/s.exec(url.trim());
  if (!match) return null;
  const mimeType = match[1]!;
  if (!mimeType.startsWith("image/")) return null;
  return { mimeType, data: match[2]! };
}

export const Route = createFileRoute("/api/vision")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: Incoming;
        try {
          body = (await request.json()) as Incoming;
        } catch {
          return jsonError("Invalid request body.", 400);
        }

        const school: School = "shafii";
        const language: Language = SUPPORTED_LANGUAGES.includes(body.language as Language)
          ? (body.language as Language)
          : "en";
        const question = (body.question ?? "").trim();
        if (!question) return jsonError("Please type what you want to ask about the photo.", 400);

        const image = parseDataUrl(body.image ?? "");
        if (!image) return jsonError("Please attach a photo (JPEG, PNG or WebP).", 400);
        if (image.data.length > 8 * 1024 * 1024)
          return jsonError("That photo is too large. Please use one under about 6 MB.", 413);

        try {
          // Sharia-only gate: anything without a fiqh angle is refused. If the
          // gate check itself fails (quota/outage), skip it — the answering
          // model is instructed to refuse non-sharia photos anyway.
          let verdict = "";
          try {
            verdict = (
              await completeText([
                { role: "system", content: GUARD },
                { role: "user", content: question },
              ])
            )
              .toUpperCase()
              .trim();
          } catch (gateError) {
            console.error("Vision gate check skipped", gateError);
          }
          if (verdict.startsWith("REJECT")) {
            return jsonError(
              "Photo questions are limited to sharia matters — ask what the ruling is on what the photo shows.",
              422,
            );
          }

          const bookIds = Array.isArray(body.bookIds)
            ? body.bookIds.filter((id): id is string => typeof id === "string").slice(0, 5)
            : [];
          const passages = await retrievePassages(question, "fatwa", school, 8, bookIds);
          const context = formatContext(passages);

          const system = `${systemPrompt("fatwa", school, language)}

MODE ADDITION: Photo question.
- A photograph is attached. Describe briefly and factually only what is relevant to the ruling (object, material, wording, ingredients, dress, animal, document), then give the ruling.
- Answer sharia questions only. If the photo or the question has no sharia angle, say so in one line and stop.
- Never guess at details you cannot see; say what you cannot determine and what the ruling would be in each case.`;

          const stream = await streamVisionAnswer(
            `${system}

${contextBlock(context, bookIds.length > 0)}`,
            question,
            image,
          );

          return new Response(stream, {
            headers: {
              "content-type": "text/plain; charset=utf-8",
              "cache-control": "no-store",
            },
          });
        } catch (error) {
          if (error instanceof AiError) return jsonError(error.message, error.status);
          console.error("Vision answer failed", error);
          return jsonError("Something went wrong while reading the photo. Please try again.", 500);
        }
      },
    },
  },
});

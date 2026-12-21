/**
 * Server-only AI layer with dynamic configurable API key slots (OpenRouter or Google Gemini)
 * and automatic failover across all enabled slots and models.
 *
 * Keys are resolved in priority order:
 *   1. Enabled slots configured in Admin -> API keys (`public.app_settings`: `AI_SLOT_1`, `AI_SLOT_2`, …)
 *   2. Legacy `GEMINI_API_KEY` / `GEMINI_CHAT_MODEL` in `public.app_settings` (if present)
 *   3. Environment secrets (`OPENROUTER_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY_1..10`, `GEMINI_API_KEY_1..10`)
 */

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

export const DEFAULT_OPENROUTER_MODEL = "google/gemini-3.8-flash";
export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
export const DEFAULT_CHAT_MODEL = DEFAULT_OPENROUTER_MODEL;
export const GEMINI_EMBED_MODEL = "gemini-embedding-001";
export const OPENROUTER_EMBED_MODEL = "google/gemini-embedding-001";
export const OPENROUTER_FREE_EMBED_MODEL = "nvidia/nemotron-3.5-embed-8b:free";
export const EMBED_DIMENSIONS = 3072;
export const DEFAULT_AI_SLOTS = 5;
export const MAX_AI_SLOTS = 100;

export type AiProviderKind = "openrouter" | "gemini";

export type AiSlotConfig = {
  slot: number; // 1..MAX_AI_SLOTS for panel slots, or next unused number for env fallbacks
  provider: AiProviderKind;
  apiKey: string;
  model: string;
  label: string;
  enabled: boolean;
  source: "panel" | "environment";
};

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

let slotsCache: { value: AiSlotConfig[]; at: number } | null = null;

/** Forget the cached admin-panel settings, e.g. after a key is saved. */
export function clearAiSettingsCache(): void {
  slotsCache = null;
}

export function detectProviderFromKey(
  apiKey: string,
  fallback: AiProviderKind = "openrouter",
): AiProviderKind {
  const trimmed = apiKey.trim();
  if (trimmed.startsWith("sk-or-")) return "openrouter";
  if (trimmed.startsWith("AIza") || trimmed.startsWith("AQ.")) return "gemini";
  return fallback;
}

function defaultModelFor(provider: AiProviderKind): string {
  return provider === "openrouter" ? DEFAULT_OPENROUTER_MODEL : DEFAULT_GEMINI_MODEL;
}

function parseSlotJson(slot: number, raw: string | null): AiSlotConfig | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AiSlotConfig>;
    const apiKey = String(parsed.apiKey ?? "").trim();
    if (!apiKey) return null;
    const provider: AiProviderKind =
      parsed.provider === "gemini" || parsed.provider === "openrouter"
        ? parsed.provider
        : detectProviderFromKey(apiKey);
    return {
      slot,
      provider,
      apiKey,
      model: String(parsed.model ?? "").trim(),
      label: String(parsed.label ?? `API Key ${slot}`).trim() || `API Key ${slot}`,
      enabled: parsed.enabled !== false,
      source: "panel",
    };
  } catch {
    return null;
  }
}

/** Reads all configured slots (all saved panel slots + environment fallbacks). */
export async function getAllConfiguredSlots(): Promise<AiSlotConfig[]> {
  if (slotsCache && Date.now() - slotsCache.at < 30_000) return slotsCache.value;

  const panelSlots: AiSlotConfig[] = [];
  let legacyGeminiKey: string | null = null;
  let legacyGeminiModel: string | null = null;

  try {
    if (process.env["SUPABASE_URL"] && process.env["SUPABASE_SERVICE_ROLE_KEY"]) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const [slotRes, legacyRes] = await Promise.all([
        supabaseAdmin.from("app_settings").select("key, value").like("key", "AI_SLOT_%"),
        supabaseAdmin
          .from("app_settings")
          .select("key, value")
          .in("key", ["GEMINI_API_KEY", "GEMINI_CHAT_MODEL"]),
      ]);

      for (const row of (slotRes.data ?? []) as { key: string; value: string | null }[]) {
        const match = row.key.match(/^AI_SLOT_(\d+)$/);
        if (!match) continue;
        const slot = Number(match[1]);
        if (!Number.isInteger(slot) || slot < 1 || slot > MAX_AI_SLOTS) continue;
        const parsed = parseSlotJson(slot, row.value);
        if (parsed) panelSlots.push(parsed);
      }
      panelSlots.sort((a, b) => a.slot - b.slot);

      const legacyMap = new Map(
        ((legacyRes.data ?? []) as { key: string; value: string | null }[]).map((r) => [
          r.key,
          r.value,
        ]),
      );
      legacyGeminiKey = legacyMap.get("GEMINI_API_KEY")?.trim() || null;
      legacyGeminiModel = legacyMap.get("GEMINI_CHAT_MODEL")?.trim() || null;
    }
  } catch (error) {
    console.error("Could not read AI settings from the database", error);
  }

  const seen = new Set(panelSlots.map((s) => `${s.provider}:${s.apiKey}`));
  const result: AiSlotConfig[] = [...panelSlots];
  const usedSlots = new Set(result.map((s) => s.slot));
  const nextEnvSlot = () => {
    let n = 1;
    while (usedSlots.has(n)) n += 1;
    usedSlots.add(n);
    return n;
  };

  const pushEnv = (
    provider: AiProviderKind,
    apiKey: string | undefined,
    model: string | undefined,
    label: string,
  ) => {
    const clean = apiKey?.trim();
    if (!clean) return;
    const detected = detectProviderFromKey(clean, provider);
    const id = `${detected}:${clean}`;
    if (seen.has(id)) return;
    seen.add(id);
    result.push({
      slot: nextEnvSlot(),
      provider: detected,
      apiKey: clean,
      model: model?.trim() ?? "",
      label,
      enabled: true,
      source: "environment",
    });
  };

  if (legacyGeminiKey) {
    pushEnv("gemini", legacyGeminiKey, legacyGeminiModel ?? undefined, "Legacy Gemini");
  }

  // Numbered env keys if provided, plus standard OPENROUTER_API_KEY / GEMINI_API_KEY
  for (let i = 1; i <= 10; i += 1) {
    pushEnv(
      "openrouter",
      process.env[`OPENROUTER_API_KEY_${i}`],
      process.env["OPENROUTER_CHAT_MODEL"],
      `Env OpenRouter ${i}`,
    );
    pushEnv(
      "gemini",
      process.env[`GEMINI_API_KEY_${i}`],
      process.env["GEMINI_CHAT_MODEL"],
      `Env Gemini ${i}`,
    );
  }
  pushEnv(
    "openrouter",
    process.env["OPENROUTER_API_KEY"],
    process.env["OPENROUTER_CHAT_MODEL"],
    "Env OpenRouter",
  );
  pushEnv("gemini", process.env["GEMINI_API_KEY"], process.env["GEMINI_CHAT_MODEL"], "Env Gemini");

  slotsCache = { value: result, at: Date.now() };
  return result;
}

/** Active slots in failover order. */
export async function getActiveSlots(): Promise<AiSlotConfig[]> {
  const all = await getAllConfiguredSlots();
  return all.filter((s) => s.enabled && s.apiKey.length > 0);
}

export async function aiProvider(): Promise<AiProviderKind | "none"> {
  const active = await getActiveSlots();
  return active[0]?.provider ?? "none";
}

export class AiError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

/** Reads an SSE body and yields the decoded `data:` payloads. */
async function* sseEvents(response: Response): AsyncGenerator<unknown> {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      for (const line of part.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          yield JSON.parse(payload);
        } catch {
          /* ignore malformed keep-alive frames */
        }
      }
    }
  }
}

function extractApiErrorMessage(body: string): string {
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string } };
    if (parsed?.error?.message) return parsed.error.message;
  } catch {
    /* ignore */
  }
  return body.slice(0, 300);
}

function friendlyStatus(status: number, body: string): AiError {
  const detail = extractApiErrorMessage(body);
  if (status === 401 || status === 403)
    return new AiError(
      detail
        ? `The AI API key was rejected (${status}): ${detail}`
        : "The AI API key was rejected. Please check your OpenRouter or Gemini keys in Admin → API keys.",
      status,
    );
  if (status === 429) {
    const reason = detail ? ` (${detail.slice(0, 220)})` : "";
    return new AiError(
      `All configured AI keys are rate limited right now. Please wait a moment and try again.${reason}`,
      429,
    );
  }
  if (status === 402)
    return new AiError(
      "The AI key has insufficient credit. Add another key in Admin → API keys or top up.",
      402,
    );
  return new AiError(`The AI service returned an error (${status}). ${detail}`, status);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function openRouterHeaders(apiKey: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
    "HTTP-Referer": "https://fiqhgpt.app",
    "X-Title": "FiqhGPT",
  };
}

function chatModelsFor(slot: AiSlotConfig): string[] {
  const primary = slot.model || defaultModelFor(slot.provider);
  const pool =
    slot.provider === "openrouter"
      ? [
          primary,
          "google/gemini-3.8-flash",
          "google/gemini-3.6-flash",
          "google/gemma-4-31b-it:free",
          "openrouter/free",
        ]
      : [primary, "gemini-2.5-flash", "gemini-2.0-flash", "gemini-flash-latest"];
  return pool.filter((m, i, all) => Boolean(m) && all.indexOf(m) === i);
}

function visionModelsFor(slot: AiSlotConfig): string[] {
  const primary = slot.model || defaultModelFor(slot.provider);
  const pool =
    slot.provider === "openrouter"
      ? [
          primary,
          "google/gemini-3.8-flash",
          "google/gemma-4-31b-it:free",
          "google/gemma-4-26b-a4b-it:free",
          "openrouter/free",
        ]
      : [primary, "gemini-2.5-flash", "gemini-2.0-flash", "gemini-flash-latest"];
  return pool.filter((m, i, all) => Boolean(m) && all.indexOf(m) === i);
}

function audioModelsFor(slot: AiSlotConfig): string[] {
  const pool =
    slot.provider === "openrouter"
      ? [
          ...(slot.model ? [slot.model] : []),
          "google/gemini-3.8-flash",
          "google/gemini-3.6-flash",
          "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
        ]
      : [
          ...(slot.model ? [slot.model] : []),
          "gemini-2.5-flash",
          "gemini-2.0-flash",
          "gemini-flash-latest",
        ];
  return pool.filter((m, i, all) => Boolean(m) && all.indexOf(m) === i);
}

/** Calls one slot's chat completions endpoint (OpenRouter or Gemini OpenAI-compat). */
async function callChatEndpoint(
  slot: AiSlotConfig,
  model: string,
  messages: unknown[],
  stream: boolean,
  maxTokens = 8192,
): Promise<Response> {
  const url =
    slot.provider === "openrouter"
      ? `${OPENROUTER_BASE}/chat/completions`
      : `${GEMINI_BASE}/openai/chat/completions`;
  const headers =
    slot.provider === "openrouter"
      ? openRouterHeaders(slot.apiKey)
      : { "Content-Type": "application/json", Authorization: `Bearer ${slot.apiKey}` };

  return fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      messages,
      max_tokens: maxTokens,
      ...(stream ? { stream: true } : {}),
    }),
  });
}

/** Tries models on a single slot; moves on fast when key/quota/payment fails so the next slot can take over. */
async function trySlotChat(
  slot: AiSlotConfig,
  messages: unknown[],
  stream: boolean,
  models: string[],
  maxTokens = 8192,
): Promise<{ res: Response; model: string } | { error: AiError }> {
  let lastStatus = 503;
  let lastBody = "";

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await callChatEndpoint(slot, model, messages, stream, maxTokens);
        if (res.ok) return { res, model };

        const body = await res.text();
        lastStatus = res.status;
        lastBody = body;

        // Invalid key or bad auth on this slot -> bail out immediately to next slot.
        if (res.status === 401 || res.status === 403) {
          return { error: friendlyStatus(res.status, body) };
        }
        // Payment/model unavailable/bad request -> try next model (e.g. :free on OpenRouter) before failing slot.
        if (res.status === 402 || res.status === 404 || res.status === 400) {
          break;
        }
        if (res.status === 429 || res.status >= 500) {
          if (attempt === 0) {
            await sleep(400);
            continue;
          }
          break;
        }
        return { error: friendlyStatus(res.status, body) };
      } catch (err) {
        lastBody = (err as Error).message;
        if (attempt === 0) await sleep(300);
      }
    }
  }

  return { error: friendlyStatus(lastStatus, lastBody) };
}

/** Streams an answer as plain text chunks, failing over across up to 5 API slots. */
export async function streamAnswer(messages: ChatMessage[]): Promise<ReadableStream<Uint8Array>> {
  const slots = await getActiveSlots();
  if (slots.length === 0) {
    throw new AiError(
      "No AI API key is configured. Add an OpenRouter or Gemini key in Admin → API keys.",
      503,
    );
  }

  const encoder = new TextEncoder();

  return new ReadableStream({
    async start(controller) {
      let produced = 0;
      let lastError: AiError | null = null;

      for (const slot of slots) {
        const models = chatModelsFor(slot);
        let slotProduced = 0;
        let turn: ChatMessage[] = messages;
        let answer = "";

        try {
          for (let round = 0; round < 4; round++) {
            const attempt = await trySlotChat(slot, turn, true, models, 8192);
            if ("error" in attempt) {
              lastError = attempt.error;
              console.error(`Slot ${slot.slot} (${slot.provider}) failed:`, attempt.error.message);
              break;
            }

            let finish: string | null = null;
            let chunkText = "";

            for await (const event of sseEvents(attempt.res)) {
              const choice = (
                event as {
                  choices?: { delta?: { content?: string }; finish_reason?: string | null }[];
                }
              ).choices?.[0];
              const delta = choice?.delta?.content;
              if (delta) {
                chunkText += delta;
                slotProduced += delta.length;
                produced += delta.length;
                controller.enqueue(encoder.encode(delta));
              }
              if (choice?.finish_reason) finish = choice.finish_reason;
            }

            answer += chunkText;
            if (finish !== "length" || !chunkText.trim()) break;

            turn = [
              ...messages,
              { role: "assistant", content: answer },
              {
                role: "user",
                content:
                  "Your previous message was cut off by the length limit. Continue the answer from exactly where it stopped. Do not repeat anything already written, do not restate the question, and do not add a new introduction.",
              },
            ];
          }
        } catch (error) {
          console.error(`Slot ${slot.slot} (${slot.provider}) stream error:`, error);
        }

        // Stop failing over once this slot actually delivered text.
        if (slotProduced > 0) break;
      }

      if (produced === 0) {
        const msg =
          lastError?.message ??
          "All configured AI services could not produce an answer right now. Please try again in a moment.";
        controller.enqueue(encoder.encode(msg));
      }
      controller.close();
    },
  });
}

/** Non-streaming completion with automatic failover across all active slots. */
export async function completeText(
  messages: ChatMessage[],
  specificSlot?: number,
): Promise<string> {
  const all = await getActiveSlots();
  const slots = specificSlot ? all.filter((s) => s.slot === specificSlot) : all;
  if (slots.length === 0) return "";

  let lastError: AiError | null = null;

  for (const slot of slots) {
    const attempt = await trySlotChat(slot, messages, false, chatModelsFor(slot), 2048);
    if ("error" in attempt) {
      lastError = attempt.error;
      console.error(
        `Slot ${slot.slot} (${slot.provider}) completeText failed:`,
        attempt.error.message,
      );
      continue;
    }
    try {
      const json = (await attempt.res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const text = json.choices?.[0]?.message?.content?.trim() ?? "";
      if (text) return text;
    } catch (err) {
      console.error(`Slot ${slot.slot} JSON parse failed:`, err);
    }
  }

  if (lastError) throw lastError;
  return "";
}

function retryDelayMs(response: Response, body: string, attempt: number): number {
  const retryAfter = response.headers.get("Retry-After");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) return Math.max(500, Math.min(seconds * 1_000, 10_000));
    const date = Date.parse(retryAfter);
    if (Number.isFinite(date)) return Math.max(500, Math.min(date - Date.now(), 10_000));
  }

  const googleDelay = body.match(/"retryDelay"\s*:\s*"([0-9.]+)s"/i)?.[1];
  if (googleDelay) return Math.max(500, Math.min(Number(googleDelay) * 1_000, 10_000));
  return 700 * 2 ** attempt + Math.floor(Math.random() * 250);
}

type EmbedResult = { ok: true; vectors: (number[] | null)[] } | { ok: false; error: AiError };

async function tryOpenRouterEmbedBatch(
  apiKey: string,
  model: string,
  input: string[],
  dimensions?: number,
): Promise<EmbedResult> {
  let lastError = new AiError("OpenRouter embedding failed.", 502);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${OPENROUTER_BASE}/embeddings`, {
        method: "POST",
        headers: openRouterHeaders(apiKey),
        body: JSON.stringify({
          model,
          input,
          ...(dimensions ? { dimensions } : {}),
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          data?: { index?: number; embedding?: number[] }[];
        };
        const ordered = [...(json.data ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
        const vectors = input.map((_, idx) => ordered[idx]?.embedding ?? null);
        if (vectors.some((v) => Array.isArray(v) && v.length === EMBED_DIMENSIONS)) {
          return { ok: true, vectors };
        }
        return {
          ok: false,
          error: new AiError("OpenRouter returned unexpected embedding dimensions.", 502),
        };
      }
      const body = await res.text();
      lastError = friendlyStatus(res.status, body);
      if ((res.status === 429 || res.status >= 500) && attempt === 0) {
        await sleep(retryDelayMs(res, body, attempt));
        continue;
      }
      return { ok: false, error: lastError };
    } catch (err) {
      lastError = new AiError((err as Error).message, 503);
      if (attempt === 0) await sleep(400);
    }
  }
  return { ok: false, error: lastError };
}

async function tryGeminiEmbedBatch(
  apiKey: string,
  input: string[],
  kind: "document" | "query",
): Promise<EmbedResult> {
  let lastError = new AiError("Gemini embedding failed.", 502);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${GEMINI_BASE}/models/${GEMINI_EMBED_MODEL}:batchEmbedContents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          requests: input.map((text) => ({
            model: `models/${GEMINI_EMBED_MODEL}`,
            content: { parts: [{ text }] },
            taskType: kind === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT",
            outputDimensionality: EMBED_DIMENSIONS,
          })),
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { embeddings?: { values?: number[] }[] };
        return {
          ok: true,
          vectors: input.map((_, index) => json.embeddings?.[index]?.values ?? null),
        };
      }
      const body = await res.text();
      lastError = friendlyStatus(res.status, body);
      if ((res.status === 429 || res.status >= 500) && attempt === 0) {
        await sleep(retryDelayMs(res, body, attempt));
        continue;
      }
      return { ok: false, error: lastError };
    } catch (err) {
      lastError = new AiError((err as Error).message, 503);
      if (attempt === 0) await sleep(400);
    }
  }
  return { ok: false, error: lastError };
}

/**
 * Embeds up to 100 texts in one request, preserving order and failing over across
 * Slot 1 -> Slot 2 -> ... -> Slot 5:
 *   Pass 1: Primary embedding (`google/gemini-embedding-001` / `gemini-embedding-001`).
 *   Pass 2: Free OpenRouter embedding (`nvidia/nemotron-3.5-embed-8b:free`, 3072 dims)
 *           across OpenRouter slots when no paid embedding slot is available.
 * Always outputs 3072-dimension vectors to match `book_passages.embedding`.
 */
export async function embedTexts(
  texts: string[],
  kind: "document" | "query" = "document",
): Promise<(number[] | null)[]> {
  if (texts.length > 100)
    throw new AiError("A maximum of 100 passages can be indexed at once.", 400);
  const cleaned = texts.map((text) => text.replace(/\s+/g, " ").trim().slice(0, 8000));
  if (cleaned.length === 0) return [];

  const slots = await getActiveSlots();
  if (slots.length === 0) {
    throw new AiError(
      "No AI API key is configured. Add an OpenRouter or Gemini key in Admin → API keys.",
      503,
    );
  }

  let lastError: AiError | null = null;

  // Pass 1: Primary embedding across active slots in priority order.
  for (const slot of slots) {
    const res =
      slot.provider === "openrouter"
        ? await tryOpenRouterEmbedBatch(slot.apiKey, OPENROUTER_EMBED_MODEL, cleaned)
        : await tryGeminiEmbedBatch(slot.apiKey, cleaned, kind);
    if (res.ok) return res.vectors;
    lastError = res.error;
  }

  // Pass 2: Free OpenRouter embedding fallback across OpenRouter slots in priority order.
  const openRouterSlots = slots.filter((s) => s.provider === "openrouter");
  if (openRouterSlots.length > 0) {
    const subBatches: string[][] = [];
    for (let i = 0; i < cleaned.length; i += 50) {
      subBatches.push(cleaned.slice(i, i + 50));
    }

    const combined: (number[] | null)[] = [];
    for (const batch of subBatches) {
      let batchVectors: (number[] | null)[] | null = null;
      for (const slot of openRouterSlots) {
        const res = await tryOpenRouterEmbedBatch(
          slot.apiKey,
          OPENROUTER_FREE_EMBED_MODEL,
          batch,
          EMBED_DIMENSIONS,
        );
        if (res.ok) {
          batchVectors = res.vectors;
          break;
        }
        lastError = res.error;
      }
      if (!batchVectors) {
        combined.length = 0;
        break;
      }
      combined.push(...batchVectors);
    }

    if (combined.length === cleaned.length) return combined;
  }

  if (lastError) throw lastError;
  return cleaned.map(() => null);
}

/** Embeds one text into a 3072-dimension vector. */
export async function embedText(
  text: string,
  kind: "document" | "query" = "document",
): Promise<number[] | null> {
  return (await embedTexts([text], kind))[0] ?? null;
}

function toBase64(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < view.length; i += step) {
    binary += String.fromCharCode(...view.subarray(i, i + step));
  }
  return btoa(binary);
}

/**
 * Transcribes spoken audio (16 kHz mono WAV from microphone dictation) using the
 * active OpenRouter or Gemini slots with automatic failover.
 */
export async function transcribeAudio(bytes: ArrayBuffer, mimeType = "audio/wav"): Promise<string> {
  const slots = await getActiveSlots();
  if (slots.length === 0) {
    throw new AiError("No AI API key is configured for transcription.", 503);
  }

  const base64 = toBase64(bytes);
  const format = mimeType.includes("mp3") || mimeType.includes("mpeg") ? "mp3" : "wav";
  const prompt =
    "Transcribe the spoken audio accurately in its original language (Arabic, English, or mixed). " +
    "Output ONLY the exact spoken words as plain text with no commentary, labels, or quotes. " +
    "If there is no speech, output an empty string.";

  let lastError: AiError | null = null;

  for (const slot of slots) {
    if (slot.provider === "openrouter") {
      const attempt = await trySlotChat(
        slot,
        [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "input_audio", input_audio: { data: base64, format } },
            ],
          },
        ],
        false,
        audioModelsFor(slot),
        1024,
      );
      if ("error" in attempt) {
        lastError = attempt.error;
        continue;
      }
      try {
        const json = (await attempt.res.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const text = (json.choices?.[0]?.message?.content ?? "").trim();
        if (text) return text;
      } catch (err) {
        lastError = new AiError((err as Error).message, 502);
      }
      continue;
    }

    // Direct Gemini generateContent with inline audio
    for (const model of audioModelsFor(slot)) {
      try {
        const res = await fetch(`${GEMINI_BASE}/models/${model}:generateContent`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": slot.apiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  { inline_data: { mime_type: mimeType || "audio/wav", data: base64 } },
                  { text: prompt },
                ],
              },
            ],
            generationConfig: { temperature: 0, maxOutputTokens: 1024 },
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: { content?: { parts?: { text?: string }[] } }[];
          };
          const text = (json.candidates?.[0]?.content?.parts ?? [])
            .map((p) => p.text ?? "")
            .join("")
            .trim();
          if (text) return text;
          break;
        }
        const body = await res.text();
        lastError = friendlyStatus(res.status, body);
        if (res.status === 401 || res.status === 403) break;
      } catch (err) {
        lastError = new AiError((err as Error).message, 503);
      }
    }
  }

  if (lastError) throw lastError;
  return "";
}

/**
 * Reads a scanned document with vision/OCR across configured Gemini or OpenRouter slots.
 * Returns plain text with `[ص N]` page markers, or "" when unavailable.
 */
export async function transcribeDocument(bytes: ArrayBuffer, mimeType: string): Promise<string> {
  const slots = await getActiveSlots();
  if (slots.length === 0) return "";
  if (bytes.byteLength > 18 * 1024 * 1024) return "";

  const base64 = toBase64(bytes);
  const prompt =
    "Transcribe every word of this book scan exactly as printed, preserving the original Arabic script and line order. " +
    "Start each page with a marker line of the form [ص N] where N is the printed page number if visible, otherwise the sequential page number. " +
    "Put chapter headings (باب / فصل / كتاب) on their own line. Output only the transcription, no commentary.";

  for (const slot of slots) {
    if (slot.provider === "gemini") {
      const model = slot.model || DEFAULT_GEMINI_MODEL;
      try {
        const res = await fetch(`${GEMINI_BASE}/models/${model}:generateContent`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": slot.apiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  { inline_data: { mime_type: mimeType || "application/pdf", data: base64 } },
                  { text: prompt },
                ],
              },
            ],
            generationConfig: { temperature: 0, maxOutputTokens: 32768 },
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: { content?: { parts?: { text?: string }[] } }[];
          };
          const text = (json.candidates?.[0]?.content?.parts ?? [])
            .map((p) => p.text ?? "")
            .join("")
            .trim();
          if (text) return text;
        }
      } catch (err) {
        console.error(`Slot ${slot.slot} Gemini OCR failed:`, err);
      }
      continue;
    }

    // OpenRouter file attachment support (PDF / image)
    const dataUrl = `data:${mimeType || "application/pdf"};base64,${base64}`;
    const attempt = await trySlotChat(
      slot,
      [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            mimeType.startsWith("image/")
              ? { type: "image_url", image_url: { url: dataUrl } }
              : { type: "file", file: { filename: "book.pdf", file_data: dataUrl } },
          ],
        },
      ],
      false,
      visionModelsFor(slot),
      16384,
    );
    if (!("error" in attempt)) {
      try {
        const json = (await attempt.res.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const text = (json.choices?.[0]?.message?.content ?? "").trim();
        if (text) return text;
      } catch {
        /* try next slot */
      }
    }
  }

  return "";
}

/* ------------------------------------------------------------------ */
/* Photo questions (vision)                                            */
/* ------------------------------------------------------------------ */

export type ImageInput = { mimeType: string; data: string };

/**
 * Streams an answer about an uploaded/captured photo, failing over across slots.
 * `data` is raw base64 (no data: prefix).
 */
export async function streamVisionAnswer(
  system: string,
  question: string,
  image: ImageInput,
): Promise<ReadableStream<Uint8Array>> {
  const slots = await getActiveSlots();
  if (slots.length === 0) {
    throw new AiError(
      "No AI API key is configured. Add an OpenRouter or Gemini key in Admin → API keys.",
      503,
    );
  }

  const encoder = new TextEncoder();
  const dataUrl = `data:${image.mimeType};base64,${image.data}`;
  const messages = [
    { role: "system", content: system },
    {
      role: "user",
      content: [
        { type: "text", text: question },
        { type: "image_url", image_url: { url: dataUrl } },
      ],
    },
  ];

  return new ReadableStream({
    async start(controller) {
      let produced = 0;
      let lastError: AiError | null = null;

      for (const slot of slots) {
        const attempt = await trySlotChat(slot, messages, true, visionModelsFor(slot), 8192);
        if ("error" in attempt) {
          lastError = attempt.error;
          console.error(
            `Vision slot ${slot.slot} (${slot.provider}) failed:`,
            attempt.error.message,
          );
          continue;
        }
        try {
          for await (const event of sseEvents(attempt.res)) {
            const delta = (event as { choices?: { delta?: { content?: string } }[] }).choices?.[0]
              ?.delta?.content;
            if (delta) {
              produced += delta.length;
              controller.enqueue(encoder.encode(delta));
            }
          }
        } catch (err) {
          console.error(`Vision stream slot ${slot.slot} failed:`, err);
        }
        if (produced > 0) break;
      }

      if (produced === 0) {
        controller.enqueue(
          encoder.encode(
            lastError?.message ??
              "The AI service could not read this photo right now. Please try again.",
          ),
        );
      }
      controller.close();
    },
  });
}

/** Tests either one specific panel slot or the active failover chain. */
export async function testAiSlot(slotNumber?: number): Promise<{
  ok: boolean;
  provider: string;
  message: string;
}> {
  const all = await getAllConfiguredSlots();
  const candidates = slotNumber
    ? all.filter((s) => s.slot === slotNumber && s.source === "panel")
    : all.filter((s) => s.enabled && s.apiKey.length > 0);

  if (candidates.length === 0) {
    return {
      ok: false,
      provider: "none",
      message: slotNumber
        ? `Slot ${slotNumber} does not have a saved key yet.`
        : "No AI API key is configured yet.",
    };
  }

  for (const slot of candidates) {
    const attempt = await trySlotChat(
      slot,
      [{ role: "user", content: "Reply with the single word: ready" }],
      false,
      chatModelsFor(slot),
      256,
    );
    if ("error" in attempt) {
      if (slotNumber) {
        return { ok: false, provider: slot.provider, message: attempt.error.message };
      }
      continue;
    }
    try {
      const json = (await attempt.res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const reply = (json.choices?.[0]?.message?.content ?? "").trim();
      if (reply) {
        return {
          ok: true,
          provider: `${slot.provider} (Slot ${slot.slot}, ${attempt.model})`,
          message: `Slot ${slot.slot} (${slot.provider} · ${attempt.model}) answered: “${reply.slice(0, 60)}”.`,
        };
      }
    } catch {
      /* continue */
    }
  }

  return {
    ok: false,
    provider: candidates[0]!.provider,
    message: "All tested API keys failed to respond. Check credits, quotas, or key validity.",
  };
}

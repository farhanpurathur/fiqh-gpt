import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type BookRow = {
  id: string;
  title: string;
  title_arabic: string | null;
  author: string | null;
  school: string;
  topic: string;
  language: string;
  file_url: string | null;
  file_type: string | null;
  status: string;
  status_message: string | null;
  passage_count: number;
  notes: string | null;
  created_at: string;
};

async function assertAdmin(context: { supabase: ReturnType<typeof Object>; userId: string }) {
  const supabase = context.supabase as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown }>;
  };
  const { data } = await supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (data !== true) throw new Error("Only an administrator can do this.");
}

export const listBooks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("books")
      .select(
        "id, title, title_arabic, author, school, topic, language, file_url, file_type, status, status_message, passage_count, notes, created_at",
      )
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as BookRow[];
  });

/** Uploads a kithab: archives the file, extracts text, and bulk-inserts chunks in parallel. */
export const uploadBook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: FormData) => input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);

    const file = data.get("file");
    if (!(file instanceof File) || file.size === 0)
      throw new Error("Please choose a file to upload.");
    if (file.size > 25 * 1024 * 1024)
      throw new Error("That file is larger than 25 MB. Please split the book into smaller files.");

    const title = String(data.get("title") ?? "").trim() || file.name;
    const titleArabic = String(data.get("title_arabic") ?? "").trim() || null;
    const author = String(data.get("author") ?? "").trim() || null;
    const school = String(data.get("school") ?? "general");
    const topic = String(data.get("topic") ?? "general");
    const language = String(data.get("language") ?? "ar");
    const notes = String(data.get("notes") ?? "").trim() || null;

    const bytes = await file.arrayBuffer();
    const { extractText, chunkText } = await import("@/lib/ingest.server");
    const { uploadToCloudinary, cloudinaryConfig } = await import("@/lib/cloudinary.server");

    // Extract text and archive original file concurrently when Cloudinary is configured.
    const cloudPromise = cloudinaryConfig()
      ? uploadToCloudinary({ name: file.name, type: file.type, bytes })
          .then((uploaded) => ({ ok: true as const, ...uploaded }))
          .catch((error: Error) => ({ ok: false as const, message: error.message }))
      : Promise.resolve(null);

    const extracted = await extractText(bytes, file.name, file.type);
    const chunks = chunkText(extracted.text);
    if (chunks.length === 0)
      throw new Error(
        "No readable text was found in that file. Scanned PDFs need to be run through OCR first, or upload a plain-text version.",
      );

    const cloudResult = await cloudPromise;
    let fileUrl: string | null = null;
    let filePublicId: string | null = null;
    let statusMessage: string | null = extracted.ocrNeeded
      ? "Very little text was found per page — this looks like a scanned PDF, so citations may be unreliable."
      : null;

    if (cloudResult === null) {
      statusMessage =
        `${statusMessage ?? ""} Cloudinary is not configured, so the original file was not archived.`.trim();
    } else if (cloudResult.ok) {
      fileUrl = cloudResult.secureUrl;
      filePublicId = cloudResult.publicId;
    } else {
      statusMessage = `${statusMessage ?? ""} File storage failed: ${cloudResult.message}`.trim();
    }

    const { data: book, error: bookError } = await context.supabase
      .from("books")
      .insert({
        title,
        title_arabic: titleArabic,
        author,
        school,
        topic,
        language,
        notes,
        file_url: fileUrl,
        file_public_id: filePublicId,
        file_type: file.name.split(".").pop()?.toLowerCase() ?? null,
        status: "indexing",
        status_message: statusMessage,
        passage_count: chunks.length,
        uploaded_by: context.userId,
      })
      .select("id")
      .single();
    if (bookError) throw new Error(bookError.message);

    const bookId = (book as { id: string }).id;
    const batchSize = 400;
    const batches: Array<
      Array<{
        book_id: string;
        school: string;
        topic: string;
        chapter: string | null;
        page_label: string | null;
        position: number;
        content: string;
      }>
    > = [];
    for (let i = 0; i < chunks.length; i += batchSize) {
      batches.push(
        chunks.slice(i, i + batchSize).map((c) => ({
          book_id: bookId,
          school,
          topic,
          chapter: c.chapter,
          page_label: c.pageLabel,
          position: c.position,
          content: c.content,
        })),
      );
    }

    // Insert up to 3 batches concurrently for fast large-book ingestion.
    for (let i = 0; i < batches.length; i += 3) {
      const results = await Promise.all(
        batches.slice(i, i + 3).map((rows) => context.supabase.from("book_passages").insert(rows)),
      );
      const failed = results.find((r) => r.error);
      if (failed?.error) throw new Error(failed.error.message);
    }

    return {
      bookId,
      passages: chunks.length,
      pages: extracted.pages,
      ocrNeeded: extracted.ocrNeeded,
    };
  });

/**
 * Embeds up to 200 passages per call (in concurrent 100-item API batches) and
 * writes all vectors back to Postgres in a single SQL RPC call.
 */
export const indexNextBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { bookId: string; limit?: number }) => input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const limit = Math.min(Math.max(data.limit ?? 100, 1), 250);

    const { data: pending, error } = await context.supabase
      .from("book_passages")
      .select("id, content")
      .eq("book_id", data.bookId)
      .is("embedding", null)
      .order("position", { ascending: true })
      .limit(limit);
    if (error) throw new Error(error.message);

    const rows = (pending ?? []) as { id: string; content: string }[];
    if (rows.length === 0) {
      await context.supabase
        .from("books")
        .update({ status: "ready", status_message: null })
        .eq("id", data.bookId);
      const { count } = await context.supabase
        .from("book_passages")
        .select("id", { count: "exact", head: true })
        .eq("book_id", data.bookId);
      return { embedded: 0, remaining: 0, done: true, total: count ?? 0 };
    }

    const { embedTexts } = await import("@/lib/ai.server");
    let embedded = 0;

    try {
      // Run 50-item slices sequentially with a short pause so free embedding tiers do not 429 on bursts.
      const slices: Array<{ id: string; content: string }[]> = [];
      for (let i = 0; i < rows.length; i += 50) {
        slices.push(rows.slice(i, i + 50));
      }

      const sliceVectors: (number[] | null)[][] = [];
      for (let s = 0; s < slices.length; s += 1) {
        if (s > 0) await new Promise((resolve) => setTimeout(resolve, 1200));
        sliceVectors.push(
          await embedTexts(
            slices[s]!.map((r) => r.content),
            "document",
          ),
        );
      }

      const idsToUpdate: string[] = [];
      const vectorsToUpdate: string[] = [];
      for (let s = 0; s < slices.length; s += 1) {
        const slice = slices[s]!;
        const vectors = sliceVectors[s] ?? [];
        for (let idx = 0; idx < slice.length; idx += 1) {
          const row = slice[idx];
          const vector = vectors[idx];
          if (!row || !vector) continue;
          idsToUpdate.push(row.id);
          vectorsToUpdate.push(`[${vector.join(",")}]`);
        }
      }

      if (idsToUpdate.length > 0) {
        const writer = process.env["SUPABASE_SERVICE_ROLE_KEY"]
          ? (await import("@/integrations/supabase/client.server")).supabaseAdmin
          : context.supabase;
        const rpcClient = writer as unknown as {
          rpc: (
            fn: string,
            args: Record<string, unknown>,
          ) => Promise<{ data: number | null; error: { message: string } | null }>;
        };

        // Write 25 vectors per RPC call so Postgres never approaches statement timeout.
        for (let i = 0; i < idsToUpdate.length; i += 25) {
          const { data: updatedCount, error: rpcError } = await rpcClient.rpc(
            "batch_update_passage_embeddings",
            {
              p_ids: idsToUpdate.slice(i, i + 25),
              p_embeddings: vectorsToUpdate.slice(i, i + 25),
            },
          );
          if (rpcError) throw new Error(rpcError.message);
          embedded += updatedCount ?? Math.min(25, idsToUpdate.length - i);
        }
      }
    } catch (error) {
      const message = (error as Error).message;
      const busy = /rate limit|busy|quota|429|503|402/i.test(message);
      await context.supabase
        .from("books")
        .update({
          status: busy ? "indexing" : "error",
          status_message: message.slice(0, 400),
        })
        .eq("id", data.bookId);
      if (!busy) throw error;
    }

    const { count: remaining } = await context.supabase
      .from("book_passages")
      .select("id", { count: "exact", head: true })
      .eq("book_id", data.bookId)
      .is("embedding", null);

    if ((remaining ?? 0) === 0) {
      await context.supabase
        .from("books")
        .update({ status: "ready", status_message: null })
        .eq("id", data.bookId);
    }

    return { embedded, remaining: remaining ?? 0, done: (remaining ?? 0) === 0, total: 0 };
  });

export const reindexBook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { bookId: string }) => input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await context.supabase
      .from("book_passages")
      .update({ embedding: null })
      .eq("book_id", data.bookId);
    await context.supabase
      .from("books")
      .update({ status: "indexing", status_message: null })
      .eq("id", data.bookId);
    return { ok: true };
  });

export const deleteBook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { bookId: string }) => input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: book } = await context.supabase
      .from("books")
      .select("file_public_id")
      .eq("id", data.bookId)
      .maybeSingle();
    const publicId = (book as { file_public_id: string | null } | null)?.file_public_id;
    if (publicId) {
      const { deleteFromCloudinary } = await import("@/lib/cloudinary.server");
      await deleteFromCloudinary(publicId);
    }
    const { error } = await context.supabase.from("books").delete().eq("id", data.bookId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getLibraryStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const [books, passages, indexed, usage, settings] = await Promise.all([
      context.supabase.from("books").select("id", { count: "exact", head: true }),
      context.supabase.from("book_passages").select("id", { count: "exact", head: true }),
      context.supabase
        .from("book_passages")
        .select("id", { count: "exact", head: true })
        .not("embedding", "is", null),
      context.supabase
        .from("usage_events")
        .select("id, mode, school, question, created_at")
        .order("created_at", { ascending: false })
        .limit(30),
      context.supabase.from("zakat_settings").select("key, value, unit, label").order("key"),
    ]);
    return {
      books: books.count ?? 0,
      passages: passages.count ?? 0,
      indexed: indexed.count ?? 0,
      usage: (usage.data ?? []) as {
        id: string;
        mode: string;
        school: string | null;
        question: string | null;
        created_at: string;
      }[],
      settings: (settings.data ?? []) as {
        key: string;
        value: number;
        unit: string | null;
        label: string | null;
      }[],
    };
  });

export const updateZakatSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { key: string; value: number }) => input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase
      .from("zakat_settings")
      .update({ value: data.value, updated_at: new Date().toISOString() })
      .eq("key", data.key);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listAdminEmails = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data } = await context.supabase.from("admin_emails").select("email").order("email");
    return (data ?? []) as { email: string }[];
  });

export const addAdminEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { email: string }) => input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const email = data.email.trim().toLowerCase();
    if (!email.includes("@")) throw new Error("Please enter a valid email address.");
    const { error } = await context.supabase.from("admin_emails").insert({ email });
    if (error && !error.message.includes("duplicate")) throw new Error(error.message);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .ilike("email", email)
      .maybeSingle();
    if (profile) {
      await supabaseAdmin
        .from("user_roles")
        .upsert(
          { user_id: (profile as { id: string }).id, role: "admin" },
          { onConflict: "user_id,role" },
        );
    }
    return { ok: true };
  });

/* ---------------------------------------------------------------- council */

export type AdminCouncilRequest = {
  id: string;
  name: string;
  email: string;
  title: string;
  content: string;
  school: string;
  status: string;
  reply: string | null;
  answered_at: string | null;
  created_at: string;
};

export const listCouncilRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await context.supabase
      .from("council_requests")
      .select("id, name, email, title, content, school, status, reply, answered_at, created_at")
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    return (data ?? []) as AdminCouncilRequest[];
  });

export const updateCouncilRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { id: string; status?: string; reply?: string }) => input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const allowed = ["pending", "in_review", "answered", "closed"];
    if (data.status && !allowed.includes(data.status))
      throw new Error("That status is not recognised.");

    const patch: {
      updated_at: string;
      status?: string;
      reply?: string | null;
      answered_at?: string | null;
    } = { updated_at: new Date().toISOString() };
    if (data.status) patch.status = data.status;
    if (data.reply !== undefined) {
      patch.reply = data.reply.trim() || null;
      if (data.reply.trim()) patch.answered_at = new Date().toISOString();
    }

    const { error } = await context.supabase
      .from("council_requests")
      .update(patch)
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteCouncilRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("council_requests").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* --------------------------------------------------------------- API keys (5 slots) */

export type ApiSlotView = {
  slot: number;
  provider: "openrouter" | "gemini";
  label: string;
  model: string;
  enabled: boolean;
  configured: boolean;
  source: "panel" | "environment" | "none";
  preview: string | null;
  updated_at: string | null;
};

function maskKey(value: string | null): string | null {
  if (!value) return null;
  if (value.length <= 10) return "••••";
  return `${value.slice(0, 7)}••••${value.slice(-4)}`;
}

/** Returns all configurable AI API key slots (OpenRouter / Gemini) with masked keys. */
export const getApiKeyStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ApiSlotView[]> => {
    await assertAdmin(context);
    const { DEFAULT_AI_SLOTS, MAX_AI_SLOTS, detectProviderFromKey } =
      await import("@/lib/ai.server");

    const rowMap = new Map<number, { value: string | null; updated_at: string }>();
    try {
      if (process.env["SUPABASE_SERVICE_ROLE_KEY"]) {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin
          .from("app_settings")
          .select("key, value, updated_at")
          .like("key", "AI_SLOT_%");
        for (const r of (data ?? []) as {
          key: string;
          value: string | null;
          updated_at: string;
        }[]) {
          const match = r.key.match(/^AI_SLOT_(\d+)$/);
          if (!match) continue;
          const slot = Number(match[1]);
          if (!Number.isInteger(slot) || slot < 1 || slot > MAX_AI_SLOTS) continue;
          rowMap.set(slot, r);
        }
      }
    } catch (err) {
      console.error("Failed reading app_settings:", err);
    }

    const envKeys: Array<{ provider: "openrouter" | "gemini"; key: string; model: string }> = [];
    if (process.env["OPENROUTER_API_KEY"]) {
      envKeys.push({
        provider: "openrouter",
        key: process.env["OPENROUTER_API_KEY"],
        model: process.env["OPENROUTER_CHAT_MODEL"] ?? "",
      });
    }
    if (process.env["GEMINI_API_KEY"]) {
      envKeys.push({
        provider: "gemini",
        key: process.env["GEMINI_API_KEY"],
        model: process.env["GEMINI_CHAT_MODEL"] ?? "",
      });
    }

    const slotNumbers = new Set<number>();
    for (let slot = 1; slot <= DEFAULT_AI_SLOTS; slot += 1) slotNumbers.add(slot);
    for (const savedSlot of rowMap.keys()) slotNumbers.add(savedSlot);
    const orderedSlots = [...slotNumbers].sort((a, b) => a - b);

    const slots: ApiSlotView[] = [];
    for (const slot of orderedSlots) {
      const row = rowMap.get(slot);
      if (row?.value) {
        try {
          const parsed = JSON.parse(row.value) as {
            provider?: string;
            apiKey?: string;
            model?: string;
            label?: string;
            enabled?: boolean;
          };
          const apiKey = String(parsed.apiKey ?? "").trim();
          const provider =
            parsed.provider === "gemini" || parsed.provider === "openrouter"
              ? parsed.provider
              : detectProviderFromKey(apiKey);
          slots.push({
            slot,
            provider,
            label: String(parsed.label ?? `API Key ${slot}`),
            model: String(parsed.model ?? ""),
            enabled: parsed.enabled !== false,
            configured: apiKey.length > 0,
            source: apiKey ? "panel" : "none",
            preview: maskKey(apiKey),
            updated_at: row.updated_at ?? null,
          });
          continue;
        } catch {
          /* fall through */
        }
      }

      const envFallback = slot === 1 ? envKeys[0] : slot === 2 ? envKeys[1] : undefined;
      if (envFallback) {
        slots.push({
          slot,
          provider: envFallback.provider,
          label: slot === 1 ? "Environment default" : `Environment fallback`,
          model: envFallback.model,
          enabled: true,
          configured: true,
          source: "environment",
          preview: maskKey(envFallback.key),
          updated_at: null,
        });
      } else {
        slots.push({
          slot,
          provider: "openrouter",
          label: `API Key ${slot}`,
          model: "",
          enabled: true,
          configured: false,
          source: "none",
          preview: null,
          updated_at: null,
        });
      }
    }
    return slots;
  });

export const saveApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (input: {
      slot: number;
      provider: "openrouter" | "gemini";
      apiKey?: string;
      model?: string;
      label?: string;
      enabled?: boolean;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { MAX_AI_SLOTS, detectProviderFromKey, clearAiSettingsCache } =
      await import("@/lib/ai.server");
    const slot = Number(data.slot);
    if (!Number.isInteger(slot) || slot < 1 || slot > MAX_AI_SLOTS) {
      throw new Error(`Slot must be between 1 and ${MAX_AI_SLOTS}.`);
    }
    if (!process.env["SUPABASE_SERVICE_ROLE_KEY"]) {
      throw new Error(
        "SUPABASE_SERVICE_ROLE_KEY is missing in the server environment, so admin-panel keys cannot be saved yet.",
      );
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: existingRow } = await supabaseAdmin
      .from("app_settings")
      .select("value")
      .eq("key", `AI_SLOT_${slot}`)
      .maybeSingle();

    let existingKey = "";
    if (existingRow?.value) {
      try {
        existingKey = String(JSON.parse(existingRow.value).apiKey ?? "");
      } catch {
        existingKey = "";
      }
    }

    const incomingKey = (data.apiKey ?? "").trim();
    const finalKey = incomingKey || existingKey;
    if (!finalKey) throw new Error("Please paste an API key first.");
    if (finalKey.length < 20) throw new Error("That does not look like a valid API key.");

    // Auto-detect provider if the pasted key clearly belongs to OpenRouter or Gemini
    const provider = incomingKey
      ? detectProviderFromKey(incomingKey, data.provider)
      : data.provider;

    const payload = {
      provider,
      apiKey: finalKey,
      model: (data.model ?? "").trim(),
      label: (data.label ?? "").trim() || `API Key ${slot}`,
      enabled: data.enabled !== false,
    };

    const { error } = await supabaseAdmin.from("app_settings").upsert(
      {
        key: `AI_SLOT_${slot}`,
        value: JSON.stringify(payload),
        updated_at: new Date().toISOString(),
        updated_by: context.userId,
      },
      { onConflict: "key" },
    );
    if (error) throw new Error(error.message);

    clearAiSettingsCache();
    return { ok: true };
  });

export const clearApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { slot: number }) => input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { MAX_AI_SLOTS, clearAiSettingsCache } = await import("@/lib/ai.server");
    const slot = Number(data.slot);
    if (!Number.isInteger(slot) || slot < 1 || slot > MAX_AI_SLOTS) {
      throw new Error(`Slot must be between 1 and ${MAX_AI_SLOTS}.`);
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("app_settings").delete().eq("key", `AI_SLOT_${slot}`);
    clearAiSettingsCache();
    return { ok: true };
  });

/** Tests either a specific slot or the active failover chain. */
export const testApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { slot?: number } | undefined) => input ?? {})
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { testAiSlot } = await import("@/lib/ai.server");
    return testAiSlot(data?.slot);
  });

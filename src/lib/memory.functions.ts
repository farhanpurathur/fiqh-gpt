import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type MemoryFact = {
  id: string;
  label: string;
  value: string;
  category: string | null;
  updated_at: string;
};

export type MemoryState = {
  /** null = has not decided yet, true = enabled, false = declined. */
  enabled: boolean | null;
  facts: MemoryFact[];
};

/** Reads the user's consent flag and their stored personal facts. */
export const getMemoryState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const { data: profile } = await supabase
      .from("profiles")
      .select("memory_enabled")
      .eq("id", userId)
      .maybeSingle();

    const { data: rows } = await supabase
      .from("personal_memory")
      .select("id, label, value, category, updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });

    return {
      enabled: (profile?.memory_enabled as boolean | null) ?? null,
      facts: (rows ?? []) as MemoryFact[],
    } satisfies MemoryState;
  });

/** Records the user's consent choice (enable or decline). */
export const setMemoryConsent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { enabled: boolean }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("profiles")
      .update({ memory_enabled: data.enabled })
      .eq("id", context.userId);
    if (error) throw error;
    return { enabled: data.enabled };
  });

/** Adds (or updates by label) a single personal fact. */
export const saveMemoryFact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { label: string; value: string; category?: string | null }) => ({
      label: String(input.label).trim().slice(0, 80),
      value: String(input.value).trim().slice(0, 500),
      category: input.category ? String(input.category).slice(0, 40) : null,
    }),
  )
  .handler(async ({ data, context }) => {
    if (!data.label || !data.value) throw new Error("A label and a value are required.");
    const { error } = await context.supabase.from("personal_memory").upsert(
      {
        user_id: context.userId,
        label: data.label,
        value: data.value,
        category: data.category,
      },
      { onConflict: "user_id,label" },
    );
    if (error) throw error;
    return { ok: true };
  });

/** Edits the value of an existing personal fact. */
export const updateMemoryFact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; value: string }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("personal_memory")
      .update({ value: String(data.value).trim().slice(0, 500) })
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw error;
    return { ok: true };
  });

/** Removes a single personal fact. */
export const deleteMemoryFact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("personal_memory")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw error;
    return { ok: true };
  });

/** Wipes every stored personal fact for the user. */
export const clearMemory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase
      .from("personal_memory")
      .delete()
      .eq("user_id", context.userId);
    if (error) throw error;
    return { ok: true };
  });

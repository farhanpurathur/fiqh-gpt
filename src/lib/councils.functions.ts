import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type CouncilScope = "online" | "global" | "regional";

export type Council = {
  id: string;
  name: string;
  name_arabic: string | null;
  manhaj: string;
  madhab: string;
  scope: string;
  country: string | null;
  region: string | null;
  city: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  languages: string | null;
  description: string | null;
  members: string | null;
  verified: boolean;
  active: boolean;
};

/** A council found by a live look-up rather than the curated list. */
export type LiveCouncil = Omit<Council, "id" | "active" | "verified"> & {
  id: string;
  live: true;
  verified: false;
  active: true;
};

export const SCOPES: { value: CouncilScope; label: string; blurb: string }[] = [
  { value: "online", label: "Online", blurb: "Answers by email or web form, wherever you live." },
  { value: "global", label: "Global", blurb: "National or international fatwa authorities." },
  { value: "regional", label: "Regional", blurb: "Councils serving your own area." },
];

export const MANHAJ_LABELS: Record<string, string> = {
  sunni: "Sunni (Ahl al-Sunna)",
  salafi: "Salafi / Athari",
  sufi: "Sunni–Sufi",
  shia: "Shia",
  other: "Other",
};

export function manhajLabel(value: string): string {
  return MANHAJ_LABELS[value] ?? value;
}

const SELECT =
  "id, name, name_arabic, manhaj, madhab, scope, country, region, city, website, email, phone, languages, description, members, verified, active";

/** Curated councils, filtered by scope, madhab and a free-text search. */
export const searchCouncils = createServerFn({ method: "POST" })
  .inputValidator(
    (input: { scope: string; madhab?: string; query?: string; location?: string }) => ({
      scope: String(input?.scope ?? "online"),
      madhab: String(input?.madhab ?? "general"),
      query: String(input?.query ?? "").slice(0, 120),
      location: String(input?.location ?? "").slice(0, 160),
    }),
  )
  .handler(async ({ data }) => {
    const { publicDb } = await import("./db.server");
    let builder = publicDb()
      .from("councils")
      .select(SELECT)
      .eq("active", true)
      .eq("scope", data.scope);

    if (data.madhab && data.madhab !== "general") {
      builder = builder.in("madhab", [data.madhab, "general"]);
    }

    const term = data.query.trim();
    if (term) {
      const like = `%${term}%`;
      builder = builder.or(
        `name.ilike.${like},name_arabic.ilike.${like},country.ilike.${like},region.ilike.${like},city.ilike.${like},description.ilike.${like}`,
      );
    }

    const { data: rows, error } = await builder.order("verified", { ascending: false }).limit(40);
    if (error) throw new Error(error.message);

    let list = (rows ?? []) as Council[];

    // For regional searches, put councils near the user's place first.
    const place = data.location.toLowerCase();
    if (data.scope === "regional" && place) {
      const score = (c: Council) =>
        [c.city, c.region, c.country]
          .filter(Boolean)
          .some((v) => place.includes(String(v).toLowerCase()) || String(v).toLowerCase().includes(place))
          ? 0
          : 1;
      list = [...list].sort((a, b) => score(a) - score(b));
    }
    return list;
  });

const LIVE_INSTRUCTION = `You are helping a Muslim find a real, currently operating fatwa council or darul ifta.
Return ONLY a JSON array (no prose, no code fences) of up to 6 real organisations that actually exist.
Each item: {"name","name_arabic","manhaj","madhab","scope","country","region","city","website","email","languages","description","members"}.
- manhaj is one of: sunni, salafi, sufi, shia, other.
- madhab is one of: shafii, hanafi, maliki, hanbali, general.
- scope is exactly the scope asked for.
- website must be the real public website if you are confident, otherwise null.
- description: one sentence on what they do. members: who sits on the council.
Never invent an organisation. If you are unsure, return fewer items or an empty array.`;

/** A live look-up for councils that are not in the curated list yet. */
export const searchCouncilsLive = createServerFn({ method: "POST" })
  .inputValidator((input: { scope: string; madhab?: string; query?: string; location?: string }) => ({
    scope: String(input?.scope ?? "online"),
    madhab: String(input?.madhab ?? "general"),
    query: String(input?.query ?? "").slice(0, 120),
    location: String(input?.location ?? "").slice(0, 160),
  }))
  .handler(async ({ data }) => {
    const { completeText } = await import("./ai.server");
    const ask = [
      `Scope: ${data.scope}`,
      `Madhab preference: ${data.madhab}`,
      data.location ? `User location: ${data.location}` : "",
      data.query ? `Search words: ${data.query}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    let raw = "";
    try {
      raw = await completeText([
        { role: "system", content: LIVE_INSTRUCTION },
        { role: "user", content: ask },
      ]);
    } catch {
      return [] as LiveCouncil[];
    }

    const match = raw.match(/\[[\s\S]*\]/);
    if (!match) return [] as LiveCouncil[];
    let parsed: unknown;
    try {
      parsed = JSON.parse(match[0]);
    } catch {
      return [] as LiveCouncil[];
    }
    if (!Array.isArray(parsed)) return [] as LiveCouncil[];

    const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
    return parsed
      .filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null)
      .map((row, index): LiveCouncil => ({
        id: `live-${index}-${String(row["name"] ?? index)}`,
        live: true,
        name: String(row["name"] ?? "Unnamed council"),
        name_arabic: text(row["name_arabic"]),
        manhaj: String(row["manhaj"] ?? "sunni"),
        madhab: String(row["madhab"] ?? "general"),
        scope: data.scope,
        country: text(row["country"]),
        region: text(row["region"]),
        city: text(row["city"]),
        website: text(row["website"]),
        email: text(row["email"]),
        phone: null,
        languages: text(row["languages"]),
        description: text(row["description"]),
        members: text(row["members"]),
        verified: false,
        active: true,
      }))
      .filter((row) => row.name.length > 2)
      .slice(0, 6);
  });

/* ------------------------------ admin side ------------------------------ */

async function assertAdmin(context: { supabase: { rpc: Function }; userId: string }) {
  const { data } = await (context.supabase as never as {
    rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: boolean | null }>;
  }).rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!data) throw new Error("Only an administrator can manage the council list.");
}

export const listAllCouncils = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context as never);
    const { data, error } = await context.supabase
      .from("councils")
      .select(SELECT)
      .order("scope")
      .order("name");
    if (error) throw new Error(error.message);
    return (data ?? []) as Council[];
  });

export type CouncilInput = {
  id?: string;
  name: string;
  name_arabic?: string | null;
  manhaj: string;
  madhab: string;
  scope: string;
  country?: string | null;
  region?: string | null;
  city?: string | null;
  website?: string | null;
  email?: string | null;
  phone?: string | null;
  languages?: string | null;
  description?: string | null;
  members?: string | null;
  verified?: boolean;
  active?: boolean;
};

export const saveCouncil = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: CouncilInput) => input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context as never);
    if (!data.name || data.name.trim().length < 3) throw new Error("Please give the council a name.");
    const row = {
      name: data.name.trim(),
      name_arabic: data.name_arabic ?? null,
      manhaj: data.manhaj || "sunni",
      madhab: data.madhab || "general",
      scope: data.scope || "online",
      country: data.country ?? null,
      region: data.region ?? null,
      city: data.city ?? null,
      website: data.website ?? null,
      email: data.email ?? null,
      phone: data.phone ?? null,
      languages: data.languages ?? null,
      description: data.description ?? null,
      members: data.members ?? null,
      verified: data.verified ?? false,
      active: data.active ?? true,
    };
    const query = data.id
      ? context.supabase.from("councils").update(row).eq("id", data.id)
      : context.supabase.from("councils").insert(row);
    const { error } = await query;
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteCouncil = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    await assertAdmin(context as never);
    const { error } = await context.supabase.from("councils").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

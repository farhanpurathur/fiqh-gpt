import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type Firm = {
  id: string;
  owner_id: string;
  name: string;
  business_type: string;
  school: string;
  currency: string;
  nisab_basis: "gold" | "silver";
  calendar: "lunar" | "solar";
  hawl_start: string;
  next_hawl_date: string | null;
  created_at: string;
};

export type FirmMember = {
  id: string;
  firm_id: string;
  email: string;
  role: "owner" | "accountant" | "reviewer";
  status: string;
  created_at: string;
};

export type FirmOwner = {
  id: string;
  firm_id: string;
  name: string;
  share_percent: number;
  notes: string | null;
};

export type ZakatRun = {
  id: string;
  firm_id: string;
  label: string;
  period_start: string | null;
  period_end: string | null;
  calendar: "lunar" | "solar";
  nisab_basis: "gold" | "silver";
  currency: string;
  status: string;
  inputs: Record<string, string | number | boolean | null>;
  result: Record<string, string | number | boolean | null>;
  splits: Array<Record<string, string | number | boolean | null>>;
  notes: string | null;
  created_at: string;
};

export const BUSINESS_TYPES = [
  { value: "trading", label: "Trading" },
  { value: "manufacturing", label: "Manufacturing" },
  { value: "services", label: "Services" },
  { value: "investment", label: "Investment" },
] as const;

export const FIRM_ROLES = [
  { value: "owner", label: "Owner — full control" },
  { value: "accountant", label: "Accountant — edits the figures" },
  { value: "reviewer", label: "Reviewer / Scholar — reads and approves" },
] as const;

/** The new enterprise tables are not in the generated types yet. */
const db = (client: unknown) => client as unknown as SupabaseClient;

/** Loads the admin client (bypasses RLS) — used for writes, with explicit auth checks. */
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Verifies the signed-in user is a member of the firm; returns the member row or throws. */
async function assertMember(firmId: string, userId: string) {
  const client = await admin();
  const { data, error } = await client
    .from("firm_members")
    .select("id, role")
    .eq("firm_id", firmId)
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("You are not a member of this firm.");
  return data as { id: string; role: string };
}

/** Every firm the signed-in user owns or is a member of. */
export const listFirms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const client = await admin();
    const { data, error } = await client
      .from("firm_members")
      .select("firm_id, role, firms(*)")
      .eq("user_id", context.userId)
      .eq("status", "active");
    if (error) throw new Error(error.message);
    const firms = ((data ?? []) as unknown as Array<{ firms: Firm | Firm[] | null }>)
      .map((row) => {
        const f = Array.isArray(row.firms) ? row.firms[0] : row.firms;
        return f ?? null;
      })
      .filter((f): f is Firm => f !== null);
    return firms;
  });

export const createFirm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      name: string;
      businessType: string;
      school: string;
      currency: string;
      nisabBasis: "gold" | "silver";
      calendar: "lunar" | "solar";
      hawlStart: string;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const name = data.name.trim();
    if (!name) throw new Error("The firm needs a name.");
    const client = await admin();
    const { data: firm, error } = await client
      .from("firms")
      .insert({
        owner_id: context.userId,
        name,
        business_type: data.businessType,
        school: data.school,
        currency: data.currency.trim().toUpperCase() || "USD",
        nisab_basis: data.nisabBasis,
        calendar: data.calendar,
        hawl_start: data.hawlStart,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    const email = (context.claims as { email?: string })?.email ?? "";
    if (email) {
      await client.from("firm_members").insert({
        firm_id: (firm as Firm).id,
        user_id: context.userId,
        email,
        role: "owner",
        status: "active",
      });
    }
    return firm as Firm;
  });

/** One firm with its team, cap table and saved zakat runs. */
export const getFirm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { firmId: string }) => input)
  .handler(async ({ data, context }) => {
    await assertMember(data.firmId, context.userId);
    const client = await admin();
    const [firmRes, membersRes, ownersRes, runsRes] = await Promise.all([
      client.from("firms").select("*").eq("id", data.firmId).single(),
      client.from("firm_members").select("*").eq("firm_id", data.firmId).order("created_at"),
      client.from("firm_owners").select("*").eq("firm_id", data.firmId).order("share_percent", { ascending: false }),
      client
        .from("zakat_runs")
        .select("*")
        .eq("firm_id", data.firmId)
        .order("created_at", { ascending: false }),
    ]);
    if (firmRes.error) throw new Error(firmRes.error.message);
    return {
      firm: firmRes.data as Firm,
      members: (membersRes.data ?? []) as FirmMember[],
      owners: (ownersRes.data ?? []) as FirmOwner[],
      runs: (runsRes.data ?? []) as ZakatRun[],
    };
  });

export const inviteMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { firmId: string; email: string; role: string }) => input)
  .handler(async ({ data, context }) => {
    const member = await assertMember(data.firmId, context.userId);
    if (member.role === "reviewer") {
      throw new Error("Only owners and accountants can invite members.");
    }
    const email = data.email.trim().toLowerCase();
    if (!email.includes("@")) throw new Error("Enter a valid email address.");
    const client = await admin();
    const { error } = await client
      .from("firm_members")
      .insert({ firm_id: data.firmId, email, role: data.role, status: "invited" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { memberId: string }) => input)
  .handler(async ({ data, context }) => {
    const client = await admin();
    // Look up the member to find the firm, then check the caller's role.
    const { data: target, error: lookupErr } = await client
      .from("firm_members")
      .select("firm_id, role")
      .eq("id", data.memberId)
      .maybeSingle();
    if (lookupErr) throw new Error(lookupErr.message);
    if (!target) throw new Error("Member not found.");
    const caller = await assertMember(target.firm_id as string, context.userId);
    if (caller.role !== "owner") {
      throw new Error("Only the firm owner can remove members.");
    }
    const { error } = await client.from("firm_members").delete().eq("id", data.memberId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Replaces the cap table in one go. */
export const saveOwners = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { firmId: string; owners: { name: string; sharePercent: number; notes?: string }[] }) =>
      input,
  )
  .handler(async ({ data, context }) => {
    const member = await assertMember(data.firmId, context.userId);
    if (member.role === "reviewer") {
      throw new Error("Only owners and accountants can edit the cap table.");
    }
    const client = await admin();
    const { error: wipe } = await client.from("firm_owners").delete().eq("firm_id", data.firmId);
    if (wipe) throw new Error(wipe.message);
    const rows = data.owners
      .filter((o) => o.name.trim())
      .map((o) => ({
        firm_id: data.firmId,
        name: o.name.trim(),
        share_percent: Number(o.sharePercent) || 0,
        notes: o.notes?.trim() || null,
      }));
    if (rows.length) {
      const { error } = await client.from("firm_owners").insert(rows);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const saveZakatRun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      firmId: string;
      label: string;
      periodStart?: string | null;
      periodEnd?: string | null;
      calendar: "lunar" | "solar";
      nisabBasis: "gold" | "silver";
      currency: string;
      inputs: Record<string, string | number | boolean | null>;
      result: Record<string, string | number | boolean | null>;
      splits: Array<Record<string, string | number | boolean | null>>;
      notes?: string | null;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    await assertMember(data.firmId, context.userId);
    const client = await admin();
    const { data: run, error } = await client
      .from("zakat_runs")
      .insert({
        firm_id: data.firmId,
        created_by: context.userId,
        label: data.label.trim() || "Zakat run",
        period_start: data.periodStart ?? null,
        period_end: data.periodEnd ?? null,
        calendar: data.calendar,
        nisab_basis: data.nisabBasis,
        currency: data.currency,
        status: "final",
        inputs: data.inputs,
        result: data.result,
        splits: data.splits,
        notes: data.notes ?? null,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return run as ZakatRun;
  });

export const deleteZakatRun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { runId: string }) => input)
  .handler(async ({ data, context }) => {
    const client = await admin();
    // Look up the run to find the firm, then check membership.
    const { data: run, error: lookupErr } = await client
      .from("zakat_runs")
      .select("firm_id")
      .eq("id", data.runId)
      .maybeSingle();
    if (lookupErr) throw new Error(lookupErr.message);
    if (!run) throw new Error("Run not found.");
    const member = await assertMember(run.firm_id as string, context.userId);
    if (member.role === "reviewer") {
      throw new Error("Only owners and accountants can delete zakat runs.");
    }
    const { error } = await client.from("zakat_runs").delete().eq("id", data.runId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

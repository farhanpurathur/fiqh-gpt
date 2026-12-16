import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type CouncilRequest = {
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
  council_name: string | null;
  council_scope: string | null;
  location: string | null;
};


export const COUNCIL_STATUSES = ["pending", "in_review", "answered", "closed"] as const;

export function councilStatusLabel(status: string): string {
  switch (status) {
    case "in_review":
      return "With the council";
    case "answered":
      return "Answered";
    case "closed":
      return "Closed";
    default:
      return "Waiting to be picked up";
  }
}

const SELECT =
  "id, name, email, title, content, school, status, reply, answered_at, created_at, council_name, council_scope, location";

/** A signed-in user sends a question to the human fatwa council. */
export const submitCouncilRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      name: string;
      email: string;
      title: string;
      content: string;
      school?: string;
      councilId?: string | null;
      councilName?: string | null;
      councilScope?: string | null;
      location?: string | null;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const name = data.name.trim();
    const email = data.email.trim().toLowerCase();
    const title = data.title.trim();
    const content = data.content.trim();

    if (name.length < 2) throw new Error("Please enter your name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new Error("Please enter a valid email address.");
    if (title.length < 4) throw new Error("Please give your question a short title.");
    if (content.length < 15)
      throw new Error("Please describe your question in a little more detail.");
    if (content.length > 8000) throw new Error("Please keep the question under 8000 characters.");

    const councilId =
      data.councilId && /^[0-9a-f-]{36}$/i.test(data.councilId) ? data.councilId : null;

    const { data: row, error } = await context.supabase
      .from("council_requests")
      .insert({
        user_id: context.userId,
        name,
        email,
        title,
        content,
        school: data.school ?? "general",
        council_id: councilId,
        council_name: data.councilName?.slice(0, 200) ?? null,
        council_scope: data.councilScope ?? null,
        location: data.location?.slice(0, 200) ?? null,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: (row as { id: string }).id };
  });

/** The requests belonging to the signed-in user, newest first. */

export const listMyCouncilRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("council_requests")
      .select(SELECT)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as CouncilRequest[];
  });

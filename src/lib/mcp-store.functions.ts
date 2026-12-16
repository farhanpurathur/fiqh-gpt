import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * A small "app store" of MCP servers a user can connect to their account.
 * Each connection is stored per user (RLS) with its own access token, and is
 * probed with a real MCP `tools/list` call before it is saved as ready.
 */

export type StoreApp = {
  id: string;
  label: string;
  blurb: string;
  /** Suggested MCP endpoint; empty means the user supplies their own. */
  url: string;
  /** How the server expects to be authenticated. */
  auth: "token" | "none";
  tokenHint?: string;
};

export const STORE_APPS: StoreApp[] = [
  {
    id: "notion",
    label: "Notion",
    blurb: "Read your Notion pages and databases.",
    url: "https://mcp.notion.com/mcp",
    auth: "token",
    tokenHint: "Notion integration token",
  },
  {
    id: "linear",
    label: "Linear",
    blurb: "Issues and projects from your Linear workspace.",
    url: "https://mcp.linear.app/mcp",
    auth: "token",
    tokenHint: "Linear personal API key",
  },
  {
    id: "google_sheets",
    label: "Google Sheets",
    blurb: "Read a balance-sheet spreadsheet you maintain yourself.",
    url: "",
    auth: "token",
    tokenHint: "Access token for your sheets MCP server",
  },
  {
    id: "custom",
    label: "Custom app",
    blurb: "Any other MCP server — paste its address and token.",
    url: "",
    auth: "token",
    tokenHint: "Access token (leave blank if the server is open)",
  },
];

export type StoreConnection = {
  id: string;
  app_id: string;
  name: string;
  url: string;
  state: string;
  tool_count: number;
};

/** Calls MCP `tools/list` over Streamable HTTP and returns the tool names. */
async function probeTools(url: string, token: string | null): Promise<string[]> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("That address is not a valid URL.");
  }
  if (parsed.protocol !== "https:") throw new Error("Only https addresses can be connected.");

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    // Required by the MCP Streamable HTTP spec; servers 406 without it.
    Accept: "application/json, text/event-stream",
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const response = await fetch(parsed.toString(), {
    method: "POST",
    redirect: "error",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  });

  const text = await response.text();
  if (response.status === 401 || response.status === 403) {
    throw new Error("That app rejected the token. Check it and try again.");
  }
  if (!response.ok) {
    console.error(`MCP tools/list failed [${response.status}]: ${text}`);
    throw new Error(`The app answered with an error (${response.status}).`);
  }

  // Streamable HTTP may answer as SSE frames; pull the JSON payload out.
  const payload = text.includes('"jsonrpc"')
    ? text
        .split("\n")
        .map((line) => (line.startsWith("data:") ? line.slice(5).trim() : line))
        .filter((line) => line.startsWith("{"))
        .pop() ?? "{}"
    : "{}";

  let json: unknown;
  try {
    json = JSON.parse(payload);
  } catch {
    throw new Error("That address did not answer like an app connector.");
  }
  const result = (json as { result?: { tools?: Array<{ name?: unknown }> } }).result;
  if (!result?.tools) throw new Error("That address did not list any tools.");
  return result.tools
    .map((tool) => (typeof tool.name === "string" ? tool.name : ""))
    .filter((name) => name.length > 0);
}

/** Apps the signed-in user has connected. */
export const listStoreConnections = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("mcp_connections")
      .select("id, app_id, name, url, state, tool_count")
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []) as StoreConnection[];
  });

/** Connects (or re-connects) one app for the signed-in user. */
export const connectStoreApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { appId: string; name: string; url: string; token: string }) => {
    if (!input.appId.trim()) throw new Error("Pick an app first.");
    if (!input.url.trim()) throw new Error("Add the app address.");
    return input;
  })
  .handler(async ({ data, context }) => {
    const token = data.token.trim() || null;
    const tools = await probeTools(data.url.trim(), token);

    const { error } = await context.supabase.from("mcp_connections").upsert(
      {
        user_id: context.userId,
        app_id: data.appId,
        name: data.name.trim() || data.appId,
        url: data.url.trim(),
        token,
        state: "ready",
        tool_count: tools.length,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,app_id" },
    );
    if (error) throw new Error(error.message);
    return { toolCount: tools.length, tools: tools.slice(0, 12) };
  });

/** Removes one connected app for the signed-in user. */
export const disconnectStoreApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("mcp_connections")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

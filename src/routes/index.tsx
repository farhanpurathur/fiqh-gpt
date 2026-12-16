import { createFileRoute } from "@tanstack/react-router";

import { AppShell } from "@/components/AppShell";
import { ChatView } from "@/components/ChatView";
import { MODES, type Mode } from "@/lib/fiqh-options";


export const Route = createFileRoute("/")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { temporary?: boolean; n?: number; mode?: Mode } => {
    const out: { temporary?: boolean; n?: number; mode?: Mode } = {};
    if (search["temporary"] === true || search["temporary"] === "true") out.temporary = true;
    const n = Number(search["n"]);
    if (Number.isFinite(n) && n > 0) out.n = n;
    const mode = search["mode"];
    if (MODES.some((m) => m.value === mode)) out.mode = mode as Mode;
    return out;
  },


  head: () => ({
    meta: [
      { title: "FiqhGPT — Mas'ala, Faraid and Zakat answered from the kithabs" },
      {
        name: "description",
        content:
          "Ask fiqh questions and get answers grounded in uploaded Arabic kithabs, with Shafi'i, Hanafi, Maliki and Hanbali positions, inheritance shares and zakat calculations.",
      },
      { property: "og:title", content: "FiqhGPT — Mas'ala, Faraid and Zakat assistant" },
      {
        property: "og:description",
        content:
          "A fiqh research assistant that cites the Arabic texts it answers from, with faraid and zakat calculators.",
      },
    ],
  }),
  component: Home,
});

function Home() {
  const { temporary, n, mode } = Route.useSearch();
  return (
    <AppShell>
      <ChatView
        key={`${temporary === true ? "t" : "s"}-${mode ?? "fatwa"}-${n ?? 0}`}
        temporary={temporary === true}
        initialMode={mode ?? "fatwa"}
      />
    </AppShell>

  );
}

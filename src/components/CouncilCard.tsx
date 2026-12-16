import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  Check,
  ChevronDown,
  Crosshair,
  Globe,
  Loader2,
  MapPin,
  Pencil,
  Search,
  Send,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
import { submitCouncilRequest } from "@/lib/council.functions";
import {
  manhajLabel,
  SCOPES,
  searchCouncils,
  searchCouncilsLive,
  type Council,
  type CouncilScope,
  type LiveCouncil,
} from "@/lib/councils.functions";
import { schoolLabel, type School } from "@/lib/fiqh-options";
import { locateMe } from "@/lib/travel.functions";
import { cn } from "@/lib/utils";

type AnyCouncil = (Council | LiveCouncil) & { live?: true };

type Step = "details" | "confirm" | "council" | "sent";

export type CouncilIntro = { heading: string; blurb: string; signedOut: string };

const DEFAULT_INTRO: CouncilIntro = {
  heading: "Not found in the kithabs — ask a human council",
  blurb: "The library has no clear ruling for this. Send the case to a mas'ala council of your own school ({school}) and follow the reply here.",
  signedOut:
    "No ruling for this was found in the uploaded kithabs. You can send it to a human mas'ala council — please sign in first so they can reply to you.",
};

export function CouncilCard({
  question,
  school,
  onDismiss,
  intro,
}: {
  question: string;
  school: School;
  onDismiss: () => void;
  intro?: Partial<CouncilIntro>;
}) {
  const copy: CouncilIntro = { ...DEFAULT_INTRO, ...intro };
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const locate = useServerFn(locateMe);
  const findCouncils = useServerFn(searchCouncils);
  const findLive = useServerFn(searchCouncilsLive);
  const submit = useServerFn(submitCouncilRequest);

  const metadata = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const suggestedName =
    (typeof metadata["display_name"] === "string" && metadata["display_name"]) ||
    (typeof metadata["full_name"] === "string" && metadata["full_name"]) ||
    (user?.email ? user.email.split("@")[0]! : "");

  const [step, setStep] = useState<Step>("details");
  const [name, setName] = useState(suggestedName);
  const [email, setEmail] = useState(user?.email ?? "");
  const [title, setTitle] = useState(question.slice(0, 80));
  const [content, setContent] = useState(question);
  const [place, setPlace] = useState("");
  const [locating, setLocating] = useState(false);

  const [scope, setScope] = useState<CouncilScope | null>(null);
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<AnyCouncil[]>([]);
  const [searching, setSearching] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [picked, setPicked] = useState<AnyCouncil | null>(null);
  const [sending, setSending] = useState(false);
  const [reference, setReference] = useState("");

  useEffect(() => {
    setName((v) => v || suggestedName);
    setEmail((v) => v || (user?.email ?? ""));
  }, [user?.id]);

  // Ask the browser where the user is, once, so regional councils are useful.
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const point = await locate({
            data: { lat: position.coords.latitude, lng: position.coords.longitude },
          });
          setPlace((current) => current || point.label);
        } catch {
          /* the typed city box is the fallback */
        } finally {
          setLocating(false);
        }
      },
      () => setLocating(false),
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }, []);

  async function runSearch(nextScope: CouncilScope, query: string) {
    setScope(nextScope);
    setSearching(true);
    setResults([]);
    setOpenId(null);
    try {
      const curated = await findCouncils({
        data: { scope: nextScope, madhab: school, query, location: place },
      });
      setResults(curated as AnyCouncil[]);
      const live = await findLive({
        data: { scope: nextScope, madhab: school, query, location: place },
      });
      const known = new Set(curated.map((c) => c.name.toLowerCase()));
      const extra = (live as AnyCouncil[]).filter((c) => !known.has(c.name.toLowerCase()));
      setResults([...(curated as AnyCouncil[]), ...extra]);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSearching(false);
    }
  }

  async function sendIt() {
    if (!picked) {
      toast.error("Choose a council first.");
      return;
    }
    setSending(true);
    try {
      const result = await submit({
        data: {
          name,
          email,
          title,
          content,
          school,
          councilId: picked.live ? null : picked.id,
          councilName: picked.name,
          councilScope: scope,
          location: place || null,
        },
      });
      setReference(result.id.slice(0, 8));
      setStep("sent");
      await queryClient.invalidateQueries({ queryKey: ["my-council"] });
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSending(false);
    }
  }

  if (!user) {
    return (
      <Shell>
        <p className="text-sm">{copy.signedOut}</p>
        <div className="mt-3 flex gap-2">
          <Link
            to="/auth"
            className="inline-flex rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Sign in
          </Link>
          <Button size="sm" variant="ghost" onClick={onDismiss}>
            Not now
          </Button>
        </div>
      </Shell>
    );
  }

  if (step === "sent") {
    return (
      <Shell>
        <p className="text-sm font-medium">Sent to {picked?.name}.</p>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Reference {reference}. You will see the reply here and on the council page.
        </p>
        <Link
          to="/council"
          className="mt-3 inline-flex rounded-lg border border-border px-3 py-1.5 text-sm"
        >
          Track this question
        </Link>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex items-start gap-2">
        <Users className="mt-0.5 size-4 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="text-sm font-semibold">{copy.heading}</p>
          <p className="text-[13px] text-muted-foreground">
            {copy.blurb.replace("{school}", schoolLabel(school))}
          </p>
        </div>
      </div>

      {step === "details" ? (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Your name">
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Email">
              <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" />
            </Field>
          </div>

          <Field label="Where you are">
            <div className="flex gap-2">
              <div className="flex flex-1 items-center gap-2 rounded-md border border-input bg-background px-3">
                <MapPin className="size-4 shrink-0 text-muted-foreground" />
                <input
                  value={place}
                  onChange={(e) => setPlace(e.target.value)}
                  placeholder={locating ? "Reading your location…" : "Town or city"}
                  className="h-9 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                />
                {locating ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : null}
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={locating}
                onClick={() => {
                  if (!navigator.geolocation) return;
                  setLocating(true);
                  navigator.geolocation.getCurrentPosition(
                    async (position) => {
                      try {
                        const point = await locate({
                          data: { lat: position.coords.latitude, lng: position.coords.longitude },
                        });
                        setPlace(point.label);
                      } catch (error) {
                        toast.error((error as Error).message);
                      } finally {
                        setLocating(false);
                      }
                    },
                    () => {
                      setLocating(false);
                      toast.info("Type your city instead.");
                    },
                  );
                }}
              >
                <Crosshair className="size-4" /> Locate me
              </Button>
            </div>
          </Field>

          <Field label="Title">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>

          <Field label="The case">
            <Textarea rows={5} value={content} onChange={(e) => setContent(e.target.value)} />
          </Field>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setStep("confirm")}>
              Review
            </Button>
            <Button size="sm" variant="ghost" onClick={onDismiss}>
              Not now
            </Button>
          </div>
        </div>
      ) : null}

      {step === "confirm" ? (
        <div className="mt-4 space-y-3">
          <div className="rounded-xl bg-surface p-3 text-sm">
            <p className="font-medium">{title}</p>
            <p className="mt-1 whitespace-pre-wrap text-[13px] text-muted-foreground">{content}</p>
            <p className="mt-2 text-[12px] text-muted-foreground">
              {name} · {email}
              {place ? ` · ${place}` : ""} · {schoolLabel(school)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setStep("details")}>
              <Pencil className="size-4" /> Edit
            </Button>
            <Button size="sm" onClick={() => setStep("council")}>
              <Check className="size-4" /> Confirm and choose a council
            </Button>
          </div>
        </div>
      ) : null}

      {step === "council" ? (
        <div className="mt-4 space-y-3">
          <div className="grid gap-2 sm:grid-cols-3">
            {SCOPES.map((s) => (
              <button
                key={s.value}
                type="button"
                onClick={() => void runSearch(s.value, term)}
                className={cn(
                  "rounded-xl border p-3 text-start transition-colors",
                  scope === s.value
                    ? "border-primary bg-surface"
                    : "border-border hover:border-primary/50",
                )}
              >
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <Globe className="size-3.5" /> {s.label}
                </span>
                <span className="mt-0.5 block text-[12px] text-muted-foreground">{s.blurb}</span>
              </button>
            ))}
          </div>

          {scope ? (
            <>
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void runSearch(scope, term);
                }}
              >
                <div className="flex flex-1 items-center gap-2 rounded-md border border-input bg-background px-3">
                  <Search className="size-4 shrink-0 text-muted-foreground" />
                  <input
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    placeholder="Search by name, country or city"
                    className="h-9 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                  />
                </div>
                <Button type="submit" size="sm" variant="secondary" disabled={searching}>
                  {searching ? <Loader2 className="size-4 animate-spin" /> : "Search"}
                </Button>
              </form>

              {searching && results.length === 0 ? (
                <p className="text-[13px] text-muted-foreground">Looking for councils…</p>
              ) : results.length === 0 ? (
                <p className="text-[13px] text-muted-foreground">
                  Nothing matched. Try another word, or a different kind of council.
                </p>
              ) : (
                <ul className="space-y-2">
                  {results.map((c) => (
                    <li
                      key={c.id}
                      className={cn(
                        "rounded-xl border p-3",
                        picked?.id === c.id ? "border-primary bg-surface" : "border-border",
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-sm font-medium">
                            {c.name}
                            {c.verified ? (
                              <BadgeCheck className="size-3.5 text-primary" aria-label="Verified" />
                            ) : null}
                            {c.live ? (
                              <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                                from the web
                              </span>
                            ) : null}
                          </p>
                          <p className="mt-0.5 text-[12px] text-muted-foreground">
                            {manhajLabel(c.manhaj)} · {schoolLabel(c.madhab)}
                            {c.city || c.country ? ` · ${[c.city, c.country].filter(Boolean).join(", ")}` : ""}
                          </p>
                        </div>
                        <div className="flex gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setOpenId(openId === c.id ? null : c.id)}
                          >
                            <ChevronDown
                              className={cn("size-4 transition-transform", openId === c.id && "rotate-180")}
                            />
                            Who they are
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={picked?.id === c.id ? "default" : "secondary"}
                            onClick={() => setPicked(c)}
                          >
                            {picked?.id === c.id ? "Selected" : "Select"}
                          </Button>
                        </div>
                      </div>

                      {openId === c.id ? (
                        <div className="mt-2 space-y-1 border-t border-border pt-2 text-[13px] text-muted-foreground">
                          {c.name_arabic ? (
                            <p dir="rtl" className="text-foreground">
                              {c.name_arabic}
                            </p>
                          ) : null}
                          {c.description ? <p>{c.description}</p> : null}
                          {c.members ? <p>Council: {c.members}</p> : null}
                          {c.languages ? <p>Languages: {c.languages}</p> : null}
                          {c.region ? <p>Serves: {c.region}</p> : null}
                          {c.website ? (
                            <a
                              href={c.website}
                              target="_blank"
                              rel="noreferrer"
                              className="text-primary underline"
                            >
                              {c.website}
                            </a>
                          ) : null}
                          {c.live ? (
                            <p className="text-[12px]">
                              Found by a live look-up — please check their website before relying on
                              them.
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="text-[13px] text-muted-foreground">
              Pick the kind of council you want, then search.
            </p>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" variant="secondary" onClick={() => setStep("confirm")}>
              Back
            </Button>
            <Button size="sm" onClick={sendIt} disabled={!picked || sending}>
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              {picked ? `Send to ${picked.name.slice(0, 28)}` : "Send"}
            </Button>
          </div>
        </div>
      ) : null}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-primary/30 bg-card p-4">{children}</div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

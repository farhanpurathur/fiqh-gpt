import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp,
  ArrowUpRight,
  AtSign,
  BookOpen,
  Building2,
  Camera,
  Check,
  ChevronDown,
  Coins,
  Copy,
  Ghost,
  ImagePlus,
  Loader2,
  Mic,
  Plug,
  Plus,
  RotateCcw,
  Scale,
  Square,
  User,
  Users,
  X,
} from "lucide-react";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AnswerMarkdown, parseAnswer, parseOutsideFlag } from "@/components/AnswerMarkdown";
import { BetaTag, BrandMark } from "@/components/BrandMark";
import { ClarifyStrip } from "@/components/ClarifyStrip";
import { CouncilCard } from "@/components/CouncilCard";
import { LanguageSelect } from "@/components/LanguageSelect";
import { PhotoFeatureAd } from "@/components/PhotoFeatureAd";
import { escalationCase, isFatwaEscalation, suggestsReferral } from "@/lib/escalate";
import { answersNote, type ClarifyAnswers, type ClarifySpec } from "@/lib/clarify";
import { TipsDialog } from "@/components/TipsDialog";
import { TravelCard } from "@/components/TravelCard";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DictationRecorder } from "@/lib/dictation";
import { DictationWave } from "@/components/DictationWave";
import { ThinkingLog, type ThinkState } from "@/components/ThinkingLog";
import { McpStoreDialog } from "@/components/McpStoreDialog";
import { useAuth } from "@/hooks/useAuth";
import { createConversation, saveMessages } from "@/lib/chat.functions";
import { getMemoryState, setMemoryConsent, type MemoryFact } from "@/lib/memory.functions";
import { Brain } from "lucide-react";
import { MODES, detectMode, type Mode, type School } from "@/lib/fiqh-options";
import { useLanguage } from "@/lib/i18n";
import { isTravelQuestion, tripNote, type TripResult } from "@/lib/travel.functions";
import { cn } from "@/lib/utils";
import { FirmPickerDialog } from "@/components/FirmPickerDialog";
import { ResearchCard } from "@/components/ResearchCard";
import { isContemporaryFiqh } from "@/lib/contemporary";
import type { Firm } from "@/lib/firm.functions";
import { listPublicBooks, type PublicBook } from "@/lib/library.functions";

/** Marks that this browser has already been shown the photo-feature ad. */
const PHOTO_AD_KEY = "fiqhgpt.photo-ad-seen";

export type ChatMessage = { role: "user" | "assistant"; content: string; image?: string };

type Props = {
  conversationId?: string;
  initialMessages?: ChatMessage[];
  initialMode?: Mode;
  initialSchool?: School;
  temporary?: boolean;
};

const MODE_ICONS: Record<Mode, typeof BookOpen> = {
  fatwa: BookOpen,
  faraid: Scale,
  zakat: Coins,
};

export function ChatView({
  conversationId,
  initialMessages = [],
  initialMode = "fatwa",
  temporary = false,
}: Props) {
  const { user, session } = useAuth();
  const { lang, rtl, t } = useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const newConversation = useServerFn(createConversation);
  const persistMessages = useServerFn(saveMessages);
  const fetchMemoryState = useServerFn(getMemoryState);
  const updateConsent = useServerFn(setMemoryConsent);
  const fetchBooks = useServerFn(listPublicBooks);

  const booksQuery = useQuery({
    queryKey: ["public-books"],
    queryFn: () => fetchBooks(),
  });
  const books = useMemo(
    () =>
      [...(booksQuery.data ?? [])].sort(
        (a, b) => (a.status === "ready" ? 0 : 1) - (b.status === "ready" ? 0 : 1),
      ),
    [booksQuery.data],
  );

  // Personal intelligence: load consent flag + stored facts for signed-in users.
  const memoryQuery = useQuery({
    queryKey: ["memory-state", user?.id],
    queryFn: () => fetchMemoryState({ data: undefined }),
    enabled: Boolean(user),
  });
  const memoryEnabled = user ? (memoryQuery.data?.enabled ?? null) : false;
  const memoryFacts = memoryQuery.data?.facts ?? ([] as MemoryFact[]);

  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [mode, setMode] = useState<Mode>(initialMode);
  const school: School = "shafii";
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingTravel, setPendingTravel] = useState<string | null>(null);
  const [pendingFatwa, setPendingFatwa] = useState<string | null>(null);
  /** A modern-issue question the kithabs did not cover: offer research articles. */
  const [pendingResearch, setPendingResearch] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [clarifying, setClarifying] = useState(false);
  const [pendingClarify, setPendingClarify] = useState<{
    question: string;
    spec: ClarifySpec;
    base: ChatMessage[];
  } | null>(null);
  const [photo, setPhoto] = useState<{ dataUrl: string; name: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [zakatScope, setZakatScope] = useState<"personal" | "firm">("personal");
  const [activeFirm, setActiveFirm] = useState<Firm | null>(null);
  const [firmPickerOpen, setFirmPickerOpen] = useState(false);
  const [storeOpen, setStoreOpen] = useState(false);
  /** The photo-feature ad is an announcement: each person sees it once only. */
  const [showPhotoAd, setShowPhotoAd] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [think, setThink] = useState<ThinkState | null>(null);
  const [selectedBooks, setSelectedBooks] = useState<PublicBook[]>([]);
  const [mentionState, setMentionState] = useState<{
    start: number;
    end: number;
    query: string;
  } | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);

  const mentionCandidates = useMemo(() => {
    if (!mentionState) return [];
    const q = mentionState.query.trim().toLowerCase();
    if (!q) return books;
    return books.filter(
      (book) =>
        book.title.toLowerCase().includes(q) ||
        (book.title_arabic?.toLowerCase().includes(q) ?? false) ||
        (book.author?.toLowerCase().includes(q) ?? false),
    );
  }, [books, mentionState]);

  function updateMentionFromCursor(value: string, cursor: number | null) {
    const pos = cursor ?? value.length;
    const before = value.slice(0, pos);
    const match = before.match(/(?:^|\s)@([^\n@]{0,40})$/);
    if (!match) {
      setMentionState(null);
      return;
    }
    const query = match[1] ?? "";
    const start = pos - query.length - 1;
    setMentionState({ start, end: pos, query });
    setMentionIndex(0);
  }

  function selectMentionBook(book: PublicBook) {
    setSelectedBooks((prev) => {
      if (prev.some((b) => b.id === book.id)) return prev;
      if (prev.length >= 5) {
        toast.error("You can mention up to 5 kithabs per question.");
        return prev;
      }
      return [...prev, book];
    });
    if (mentionState) {
      const before = input.slice(0, mentionState.start);
      const after = input.slice(mentionState.end);
      const next = `${before}${after.replace(/^\s+/, "")}`.replace(/\s{2,}/g, " ");
      setInput(next);
    }
    setMentionState(null);
    setMentionIndex(0);
    requestAnimationFrame(() => {
      resizeTextarea();
      textareaRef.current?.focus();
    });
  }

  function openMentionPicker() {
    if (mentionState) {
      setMentionState(null);
      textareaRef.current?.focus();
      return;
    }
    const needsSpace = input.length > 0 && !/\s$/.test(input);
    const next = `${input}${needsSpace ? " " : ""}@`;
    const start = next.length - 1;
    setInput(next);
    setMentionState({ start, end: next.length, query: "" });
    setMentionIndex(0);
    requestAnimationFrame(() => {
      resizeTextarea();
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(next.length, next.length);
      }
    });
  }
  const [transcribing, setTranscribing] = useState(false);
  const recorderRef = useRef<DictationRecorder | null>(null);

  const getMicLevels = useCallback(
    () => recorderRef.current?.levels(56) ?? new Array(56).fill(0),
    [],
  );

  async function toggleDictation() {
    if (transcribing) return;
    if (!dictating) {
      try {
        const recorder = new DictationRecorder();
        await recorder.start();
        recorderRef.current = recorder;
        setDictating(true);
      } catch {
        toast.error("Microphone access is needed to dictate.");
      }
      return;
    }
    const recorder = recorderRef.current;
    recorderRef.current = null;
    setDictating(false);
    if (!recorder) return;
    const blob = await recorder.stop();
    if (blob.size < 2048) {
      toast.error("That recording was empty — please try again.");
      return;
    }
    setTranscribing(true);
    try {
      const form = new FormData();
      form.append("file", blob, "recording.wav");
      const res = await fetch("/api/transcribe", { method: "POST", body: form });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        toast.error(data.error ?? "Could not transcribe — please try again.");
        return;
      }
      setInput((prev) => (prev.trim() ? `${prev.trim()} ${data.text}` : data.text!));
      requestAnimationFrame(resizeTextarea);
    } catch {
      toast.error("Could not transcribe — please try again.");
    } finally {
      setTranscribing(false);
    }
  }

  useEffect(() => {
    try {
      if (localStorage.getItem(PHOTO_AD_KEY)) return;
      setShowPhotoAd(true);
      localStorage.setItem(PHOTO_AD_KEY, "1");
    } catch {
      /* storage unavailable — simply skip the ad */
    }
  }, []);

  const persists = Boolean(user) && !temporary;
  const empty = messages.length === 0;

  useEffect(() => {
    setMessages(initialMessages);
    setMode(initialMode);
    setPendingClarify(null);
    setPendingTravel(null);
    setPendingFatwa(null);
    setClarifying(false);
  }, [conversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy, clarifying, pendingClarify]);

  const activeMode = t.modes[mode];
  const ActiveModeIcon = MODE_ICONS[mode];

  /**
   * Switching mode leaves the current chat saved in the sidebar and opens a
   * fresh one in the chosen mode, rather than changing an answered thread.
   */
  function switchMode(next: Mode) {
    if (next === mode) return;
    if (messages.length === 0) {
      setMode(next);
      return;
    }
    abortRef.current?.abort();
    void navigate({
      to: "/",
      search: { mode: next, n: Date.now(), ...(temporary ? { temporary: true } : {}) },
    });
  }

  function toggleTemporary() {
    abortRef.current?.abort();
    void navigate({
      to: "/",
      search: {
        mode,
        n: Date.now(),
        ...(temporary ? {} : { temporary: true }),
      },
    });
  }

  async function copyAnswer(index: number, content: string) {
    try {
      const { body } = parseAnswer(content);
      await navigator.clipboard.writeText(parseOutsideFlag(body).body.trim());
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex((v) => (v === index ? null : v)), 1500);
    } catch {
      toast.error("Could not copy the answer.");
    }
  }

  /** Re-ask the question that produced a given assistant answer. */
  function retryAnswer(index: number) {
    if (busy || clarifying) return;
    const userIndex = index - 1;
    const userMsg = messages[userIndex];
    if (!userMsg || userMsg.role !== "user") return;
    const base = messages.slice(0, userIndex);
    setPendingFatwa(null);
    setPendingTravel(null);
    setPendingClarify(null);
    setMessages([...base, userMsg]);
    void send(userMsg.content, {
      base,
      skipClarify: true,
      skipTravel: true,
      skipFatwa: true,
    });
  }

  /** Open the fatwa-council card for the case that produced this answer. */
  function ascendAnswer(index: number) {
    const userMsg = messages[index - 1];
    const caseText =
      userMsg?.role === "user" && userMsg.content.trim()
        ? userMsg.content
        : messages[index]?.content.slice(0, 600) || "The case discussed above.";
    setPendingFatwa(caseText);
    requestAnimationFrame(() =>
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }),
    );
  }

  function resizeTextarea() {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }

  /** Reads a chosen/captured picture, shrinking it so the upload stays small. */
  function attachPhoto(file: File | undefined | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose a photo.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const source = String(reader.result ?? "");
      const img = new Image();
      img.onload = () => {
        const max = 1400;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          setPhoto({ dataUrl: source, name: file.name });
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setPhoto({ dataUrl: canvas.toDataURL("image/jpeg", 0.85), name: file.name });
      };
      img.onerror = () => setPhoto({ dataUrl: source, name: file.name });
      img.src = source;
    };
    reader.onerror = () => toast.error("That photo could not be read.");
    reader.readAsDataURL(file);
  }

  /** Sends the attached photo with the question to the sharia-only vision route. */
  async function sendPhoto(text: string) {
    const question = text.trim();
    const attached = photo;
    if (!attached || busy || clarifying) return;
    if (!question) {
      toast.error("Please type what you want to ask about this photo.");
      return;
    }

    const activeBooks = selectedBooks;
    const bookIds = activeBooks.map((b) => b.id);
    const displayQuestion = activeBooks.length
      ? `${activeBooks.map((b) => `@${b.title}`).join(" ")} ${question}`
      : question;

    const history: ChatMessage[] = [
      ...messages,
      { role: "user", content: displayQuestion, image: attached.dataUrl },
    ];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setPhoto(null);
    setSelectedBooks([]);
    setMentionState(null);
    setBusy(true);
    setThink({
      stage: 0,
      chars: 0,
      steps: ["Reading the photo", "Checking it against the sharia rules", "Composing the answer"],
    });
    requestAnimationFrame(resizeTextarea);

    const controller = new AbortController();
    abortRef.current = controller;
    let answer = "";

    try {
      const response = await fetch("/api/vision", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          school,
          language: lang,
          bookIds,
          question,
          image: attached.dataUrl,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "The assistant could not read that photo.");
      }

      const photoSteps = [
        "Reading the photo",
        "Checking it against the sharia rules",
        "Composing the answer",
      ];
      setThink({ stage: 1, chars: 0, steps: photoSteps });
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        answer += decoder.decode(value, { stream: true });
        setMessages([...history, { role: "assistant", content: answer }]);
        setThink({ stage: 2, chars: answer.length, steps: photoSteps });
      }
      setThink({ stage: 2, chars: answer.length, steps: photoSteps, done: true });

      if (!answer.trim()) throw new Error("The assistant returned an empty answer.");

      if (persists) {
        let id = conversationId;
        if (!id) {
          const created = await newConversation({
            data: { mode, school, title: question.slice(0, 80) },
          });
          id = created.id;
        }
        await persistMessages({
          data: {
            conversationId: id,
            messages: [
              { role: "user", content: `[Photo question] ${displayQuestion}` },
              { role: "assistant", content: answer },
            ],
            ...(conversationId ? {} : { title: displayQuestion.slice(0, 80) }),
          },
        });
        await queryClient.invalidateQueries({ queryKey: ["conversations"] });
        if (!conversationId) {
          navigate({ to: "/c/$conversationId", params: { conversationId: id } });
        }
      }
    } catch (error) {
      setThink(null);
      if ((error as Error).name === "AbortError") {
        setMessages([...history, { role: "assistant", content: answer || "_Stopped._" }]);
      } else {
        toast.error((error as Error).message);
        setMessages(messages);
        setInput(question);
        setPhoto(attached);
        setSelectedBooks(activeBooks);
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  }

  function submitComposer() {
    if (photo) void sendPhoto(input);
    else void send(input);
  }

  async function send(
    text: string,
    options?: {
      skipTravel?: boolean;
      skipClarify?: boolean;
      skipFatwa?: boolean;
      replaceLastUser?: boolean;
      base?: ChatMessage[];
    },
  ) {
    const question = text.trim();
    if (!question || busy || clarifying) return;

    // Follow the question's topic: a faraid or zakat question flips the
    // Mas'ala / Faraid / Zakat switch, and a plain mas'ala flips it back.
    // This only moves the section navigation — the question itself is not
    // resent or rewritten.
    const askMode = detectMode(question);
    if (askMode !== mode) setMode(askMode);

    // Ascending to a human fatwa council: show the fatwa card straight away —
    // no clarification round and no library consultation.
    if (!options?.skipFatwa && isFatwaEscalation(question)) {
      setMessages([...messages, { role: "user", content: question }]);
      setPendingFatwa(escalationCase(question, messages));
      setPendingTravel(null);
      setPendingClarify(null);
      setInput("");
      requestAnimationFrame(resizeTextarea);
      return;
    }

    // Travel questions need a real distance first — ask for it inside the chat.
    if (askMode === "fatwa" && !options?.skipTravel && isTravelQuestion(question)) {
      setMessages([...messages, { role: "user", content: question }]);
      setPendingTravel(question);
      setInput("");
      requestAnimationFrame(resizeTextarea);
      return;
    }

    const base = options?.base ?? (options?.replaceLastUser ? messages.slice(0, -1) : messages);

    // Dynamic human-in-the-loop: let the model decide which details it still needs.
    if (!options?.skipClarify) {
      setMessages([...base, { role: "user", content: question }]);
      setPendingClarify(null);
      setPendingTravel(null);
      setInput("");
      setClarifying(true);
      requestAnimationFrame(resizeTextarea);
      try {
        const response = await fetch("/api/clarify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ mode: askMode, school, language: lang, question }),
        });
        const spec = (await response.json()) as ClarifySpec;
        if (spec?.needed && spec.fields?.length) {
          setPendingClarify({ question, spec, base });
          setClarifying(false);
          return;
        }
      } catch {
        // Clarification is best-effort — fall through to the answer.
      }
      setClarifying(false);
    }

    const activeBooks = selectedBooks;
    const bookIds = activeBooks.map((b) => b.id);
    const displayQuestion = activeBooks.length
      ? `${activeBooks.map((b) => `@${b.title}`).join(" ")} ${question}`
      : question;

    const apiHistory = [...base, { role: "user" as const, content: question }];
    const history = [...base, { role: "user" as const, content: displayQuestion }];
    setPendingTravel(null);
    setPendingClarify(null);
    setPendingFatwa(null);
    setPendingResearch(null);
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setSelectedBooks([]);
    setMentionState(null);
    setBusy(true);
    setThink({ stage: 0, chars: 0 });
    requestAnimationFrame(resizeTextarea);

    const controller = new AbortController();
    abortRef.current = controller;
    let answer = "";

    // Temporary chats stay fully private: never attach the session token, so the
    // server can neither inject nor extract personal memory for them.
    const token = !temporary ? session?.access_token : undefined;

    try {
      setThink({ stage: 1, chars: 0 });
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          mode: askMode,
          school,
          language: lang,
          bookIds,
          messages: apiHistory,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error ?? "The assistant could not answer right now.");
      }

      setThink({ stage: 2, chars: 0 });
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        answer += decoder.decode(value, { stream: true });
        setMessages([...history, { role: "assistant", content: answer }]);
        setThink({ stage: 3, chars: answer.length });
      }
      setThink({ stage: 3, chars: answer.length, done: true });

      if (!answer.trim()) throw new Error("The assistant returned an empty answer.");

      // Fiqh al-muasara: the library held no mas'ala, so offer modern research.
      if (
        Number(response.headers.get("x-passage-count") ?? "0") === 0 &&
        isContemporaryFiqh(question)
      ) {
        setPendingResearch(question);
      }

      if (persists) {
        let id = conversationId;
        if (!id) {
          const created = await newConversation({
            data: { mode: askMode, school, title: displayQuestion.slice(0, 80) },
          });
          id = created.id;
        }
        await persistMessages({
          data: {
            conversationId: id,
            messages: [
              { role: "user", content: displayQuestion },
              { role: "assistant", content: answer },
            ],
            ...(conversationId ? {} : { title: displayQuestion.slice(0, 80) }),
          },
        });
        await queryClient.invalidateQueries({ queryKey: ["conversations"] });
        if (!conversationId) {
          navigate({ to: "/c/$conversationId", params: { conversationId: id } });
        }
      }
    } catch (error) {
      setThink(null);
      if ((error as Error).name === "AbortError") {
        setMessages([...history, { role: "assistant", content: answer || "_Stopped._" }]);
      } else {
        toast.error((error as Error).message);
        setMessages(history);
        setInput(question);
        setSelectedBooks(activeBooks);
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  }

  return (
    <div className="font-chat flex h-full min-h-0 flex-col">
      {/* Upper controls: Shafi'i badge, Tips, session status, and Language selector */}
      <div className="shrink-0 border-b border-border bg-background/80 py-2 pl-14 pr-3 backdrop-blur md:pl-3">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2">
          <span className="inline-flex h-8 items-center rounded-full border border-border bg-surface px-3 text-[12.5px] font-medium text-muted-foreground">
            {t.shafiiBadge}
          </span>

          <TipsDialog mode={mode} />

          <div className="ml-auto flex items-center gap-2">
            {!temporary && !user ? (
              <span className="hidden text-[12px] text-muted-foreground lg:inline">
                {t.notSignedIn}
              </span>
            ) : null}
            <button
              type="button"
              onClick={toggleTemporary}
              aria-pressed={temporary}
              title={temporary ? t.temporaryBadge : t.temporaryChat}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors",
                temporary
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-surface text-muted-foreground hover:text-foreground",
              )}
            >
              <Ghost className="size-3.5" />
              <span>{t.temporaryChat}</span>
            </button>
            <LanguageSelect />
          </div>
        </div>
      </div>

      {/* Transcript */}
      <div className="min-h-0 flex-1 overflow-y-auto" dir={rtl ? "rtl" : "ltr"}>
        {empty ? (
          <div className="mx-auto flex max-w-3xl flex-col items-center px-4 py-14 text-center">
            <BrandMark size={54} />
            <div className="mt-3 flex items-center gap-1.5">
              <span className="font-display text-sm font-semibold tracking-tight">FiqhGPT</span>
              <BetaTag />
            </div>
            <h1 className="mt-5 text-2xl font-semibold sm:text-3xl">{t.askHeading}</h1>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">{activeMode.blurb}</p>

            {mode === "zakat" ? (
              <div className="mt-8 grid w-full gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setZakatScope("personal")}
                  className={cn(
                    "rounded-2xl border bg-card p-4 text-start transition-colors hover:bg-surface",
                    zakatScope === "personal" ? "border-primary" : "border-border",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <User className="size-4 text-primary" />
                    <h2 className="text-sm font-semibold">{t.personalTitle}</h2>
                  </div>
                  <p className="mt-1.5 text-[13px] text-muted-foreground">{t.personalDesc}</p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZakatScope("firm");
                    setFirmPickerOpen(true);
                  }}
                  className={cn(
                    "rounded-2xl border bg-card p-4 text-start transition-colors hover:bg-surface",
                    zakatScope === "firm" ? "border-primary" : "border-border",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <Building2 className="size-4 text-primary" />
                    <h2 className="text-sm font-semibold">{t.firmTitle}</h2>
                  </div>
                  <p className="mt-1.5 text-[13px] text-muted-foreground">{t.firmDesc}</p>
                  {activeFirm ? (
                    <p className="mt-2 text-[12px] font-medium text-primary">{activeFirm.name}</p>
                  ) : null}
                </button>

                {zakatScope === "personal" ? (
                  <div className="grid gap-2 sm:col-span-2">
                    {activeMode.suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => send(s)}
                        className="rounded-xl border border-border bg-card px-4 py-3 text-start text-sm transition-colors hover:border-primary/50 hover:bg-surface"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="mt-8 grid w-full gap-2 sm:grid-cols-1">
                {activeMode.suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="rounded-xl border border-border bg-card px-4 py-3 text-start text-sm transition-colors hover:border-primary/50 hover:bg-surface"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {showPhotoAd ? (
              <div className="mt-4 w-full">
                <PhotoFeatureAd onTry={() => galleryInputRef.current?.click()} />
              </div>
            ) : null}
          </div>
        ) : (
          <div className="mx-auto max-w-3xl px-4 py-6">
            {messages.map((m, index) =>
              m.role === "user" ? (
                <div key={index} className="mb-6 flex flex-col items-end gap-2">
                  {m.image ? (
                    <img
                      src={m.image}
                      alt="Photo sent with the question"
                      className="max-h-64 max-w-[85%] rounded-2xl border border-border object-contain"
                    />
                  ) : null}
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-user-bubble px-4 py-2.5 text-[0.95rem] text-user-bubble-foreground">
                    {m.content}
                  </div>
                </div>
              ) : (
                <div key={index} className="mb-8 flex gap-3">
                  <BrandMark size={26} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    {think && index === messages.length - 1 ? (
                      <div className="mb-3">
                        <ThinkingLog state={think} />
                      </div>
                    ) : null}
                    {m.content ? (
                      <>
                        <AnswerMarkdown content={m.content} />
                        {busy && index === messages.length - 1 ? <TypingDots /> : null}
                        {!busy ? (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void copyAnswer(index, m.content)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
                            >
                              {copiedIndex === index ? (
                                <Check className="size-3.5" />
                              ) : (
                                <Copy className="size-3.5" />
                              )}
                              {copiedIndex === index ? t.copied : t.copy}
                            </button>
                            {index === messages.length - 1 ? (
                              <button
                                type="button"
                                onClick={() => retryAnswer(index)}
                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
                              >
                                <RotateCcw className="size-3.5" /> {t.retry}
                              </button>
                            ) : null}
                            {suggestsReferral(m.content) && !pendingFatwa ? (
                              <button
                                type="button"
                                onClick={() => ascendAnswer(index)}
                                className="inline-flex items-center gap-1 rounded-md border border-primary/40 px-2 py-1 text-[12px] font-medium text-primary transition-colors hover:bg-surface"
                              >
                                <Users className="size-3.5" /> {t.ascendCouncil}
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </>
                    ) : think && index === messages.length - 1 ? null : (
                      <p className="flex items-center gap-2 text-sm text-muted-foreground">
                        {t.consultingLibrary}
                        <TypingDots />
                      </p>
                    )}
                  </div>
                </div>
              ),
            )}

            {pendingTravel ? (
              <div className="mb-8 flex gap-3">
                <BrandMark size={26} className="mt-0.5" />
                <div className="min-w-0 flex-1">
                  <TravelCard
                    onConfirm={(trip: TripResult) => {
                      const question = pendingTravel;
                      setPendingTravel(null);
                      void send(`${question}${tripNote(trip)}`, {
                        skipTravel: true,
                        replaceLastUser: true,
                      });
                    }}
                    onSkip={() => {
                      const question = pendingTravel;
                      setPendingTravel(null);
                      void send(question, { skipTravel: true, replaceLastUser: true });
                    }}
                  />
                </div>
              </div>
            ) : null}

            {pendingFatwa ? (
              <div className="mb-8 flex gap-3">
                <BrandMark size={26} className="mt-0.5" />
                <div className="min-w-0 flex-1">
                  <CouncilCard
                    question={pendingFatwa}
                    school={school}
                    onDismiss={() => setPendingFatwa(null)}
                    intro={{
                      heading: "Ascending this case to a human fatwa council",
                      blurb:
                        "As you asked, this case goes to a human mas'ala council of your school ({school}) instead of the library. Fill in the details and choose the council.",
                      signedOut:
                        "You asked for a human fatwa council. Please sign in first so the council can reply to you.",
                    }}
                  />
                </div>
              </div>
            ) : null}

            {clarifying ? (
              <div className="mb-8 flex gap-3">
                <BrandMark size={26} className="mt-0.5" />
                <p className="flex items-center gap-2 pt-0.5 text-sm text-muted-foreground">
                  {t.checkingDetails}
                  <TypingDots />
                </p>
              </div>
            ) : null}

            {pendingResearch ? (
              <div className="mb-8 flex gap-3">
                <BrandMark size={26} className="mt-0.5" />
                <div className="min-w-0 flex-1">
                  <ResearchCard
                    question={pendingResearch}
                    onDismiss={() => setPendingResearch(null)}
                  />
                </div>
              </div>
            ) : null}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Personal intelligence consent — shown once to signed-in undecided users. */}
      {user && memoryEnabled === null && !busy ? (
        <div className="shrink-0 border-t border-border bg-primary/5 px-3 py-2.5">
          <div className="mx-auto flex max-w-3xl items-start gap-3">
            <Brain className="mt-0.5 size-4 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium leading-snug">{t.personalMemoryTitle}</p>
              <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">
                {t.personalMemoryDesc}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                size="sm"
                className="h-7 rounded-full px-3 text-[12px]"
                onClick={async () => {
                  try {
                    await updateConsent({ data: { enabled: true } });
                    await queryClient.invalidateQueries({ queryKey: ["memory-state"] });
                  } catch {
                    toast.error("Could not save that choice. Please try again.");
                  }
                }}
              >
                {t.enable}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 rounded-full px-3 text-[12px]"
                onClick={async () => {
                  try {
                    await updateConsent({ data: { enabled: false } });
                    await queryClient.invalidateQueries({ queryKey: ["memory-state"] });
                  } catch {
                    /* best-effort */
                  }
                }}
              >
                {t.notNow}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Composer */}
      <div className="shrink-0 border-t border-border bg-background px-3 pb-4 pt-3">
        <form
          className="mx-auto max-w-3xl"
          onSubmit={(event) => {
            event.preventDefault();
            submitComposer();
          }}
        >
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(event) => {
              attachPhoto(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              attachPhoto(event.target.files?.[0]);
              event.target.value = "";
            }}
          />

          {/* Ask-back: narrows the mas'ala right above the message box. */}
          {pendingClarify ? (
            <ClarifyStrip
              spec={pendingClarify.spec}
              onSubmit={(answers: ClarifyAnswers) => {
                const { question, spec } = pendingClarify;
                setPendingClarify(null);
                void send(`${question}${answersNote(spec, answers)}`, {
                  skipClarify: true,
                  skipTravel: true,
                  replaceLastUser: true,
                });
              }}
              onSkip={() => {
                const { question } = pendingClarify;
                setPendingClarify(null);
                void send(question, {
                  skipClarify: true,
                  skipTravel: true,
                  replaceLastUser: true,
                });
              }}
            />
          ) : null}

          {photo ? (
            <div className="mb-2 flex items-center gap-3 rounded-2xl border border-primary/40 bg-card p-2">
              <img
                src={photo.dataUrl}
                alt="Photo to ask about"
                className="size-14 rounded-xl object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium">{photo.name || "Photo"}</p>
                <p className="text-[12px] text-muted-foreground">{t.photoCaption}</p>
              </div>
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => setPhoto(null)}
                className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
          ) : null}

          <div className="relative flex flex-col gap-1.5 rounded-2xl border border-border bg-card p-2.5 shadow-sm focus-within:border-primary/60">
            {mentionState ? (
              <div
                role="listbox"
                aria-label={t.mentionBooksTitle}
                className="absolute bottom-full left-0 right-0 z-30 mb-2 overflow-hidden rounded-2xl border border-border bg-popover p-1.5 shadow-lg"
              >
                <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  <span>{t.mentionBooksTitle}</span>
                  <span className="normal-case tracking-normal opacity-80">{t.selectBookHint}</span>
                </div>
                {booksQuery.isLoading ? (
                  <div className="flex items-center gap-2 px-3 py-3 text-[13px] text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Loading kithabs…</span>
                  </div>
                ) : mentionCandidates.length === 0 ? (
                  <p className="px-3 py-2.5 text-[13px] text-muted-foreground">
                    {t.mentionBooksEmpty}
                  </p>
                ) : (
                  <div className="max-h-60 overflow-y-auto">
                    {mentionCandidates.map((book, idx) => {
                      const alreadySelected = selectedBooks.some((b) => b.id === book.id);
                      const highlighted =
                        idx === Math.min(mentionIndex, mentionCandidates.length - 1);
                      return (
                        <button
                          key={book.id}
                          type="button"
                          role="option"
                          aria-selected={highlighted}
                          onMouseDown={(event) => {
                            event.preventDefault();
                            selectMentionBook(book);
                          }}
                          className={cn(
                            "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-start transition-colors",
                            highlighted ? "bg-accent text-accent-foreground" : "hover:bg-accent/60",
                          )}
                        >
                          <BookOpen className="size-4 shrink-0 text-primary" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-[13px] font-medium">{book.title}</span>
                              {book.title_arabic ? (
                                <span className="truncate font-arabic text-[12px] text-muted-foreground">
                                  {book.title_arabic}
                                </span>
                              ) : null}
                            </div>
                            <p className="truncate text-[11.5px] text-muted-foreground">
                              {[book.author, book.status !== "ready" ? book.status : null]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                          {alreadySelected ? (
                            <Check className="size-4 shrink-0 text-primary" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}

            {selectedBooks.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 px-1 pt-0.5">
                {selectedBooks.map((book) => (
                  <span
                    key={book.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[12px] font-medium text-primary"
                  >
                    <BookOpen className="size-3 shrink-0" />
                    <span className="max-w-[200px] truncate">@{book.title}</span>
                    <button
                      type="button"
                      aria-label={`${t.removeBookLabel}: ${book.title}`}
                      onClick={() =>
                        setSelectedBooks((prev) => prev.filter((item) => item.id !== book.id))
                      }
                      className="rounded-full p-0.5 transition-colors hover:bg-primary/20"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            {dictating ? (
              <DictationWave getLevels={getMicLevels} />
            ) : (
              <textarea
                ref={textareaRef}
                value={input}
                rows={1}
                dir="auto"
                placeholder={photo ? t.photoPlaceholder : t.askPlaceholder(activeMode.label)}
                onChange={(event) => {
                  const val = event.target.value;
                  setInput(val);
                  updateMentionFromCursor(val, event.target.selectionStart);
                  resizeTextarea();
                }}
                onKeyDown={(event) => {
                  if (mentionState) {
                    if (event.key === "ArrowDown" && mentionCandidates.length > 0) {
                      event.preventDefault();
                      setMentionIndex((i) => (i + 1) % mentionCandidates.length);
                      return;
                    }
                    if (event.key === "ArrowUp" && mentionCandidates.length > 0) {
                      event.preventDefault();
                      setMentionIndex(
                        (i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length,
                      );
                      return;
                    }
                    if (
                      (event.key === "Enter" || event.key === "Tab") &&
                      !event.shiftKey &&
                      mentionCandidates.length > 0
                    ) {
                      event.preventDefault();
                      const chosen =
                        mentionCandidates[Math.min(mentionIndex, mentionCandidates.length - 1)];
                      if (chosen) selectMentionBook(chosen);
                      return;
                    }
                    if (event.key === "Escape") {
                      event.preventDefault();
                      setMentionState(null);
                      return;
                    }
                  }
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    submitComposer();
                  }
                }}
                className="max-h-[200px] w-full resize-none bg-transparent px-1.5 py-1.5 text-[0.95rem] outline-none placeholder:text-muted-foreground"
              />
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8 rounded-full"
                      aria-label="Add a photo"
                    >
                      <Plus className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56 rounded-xl">
                    <DropdownMenuItem onSelect={() => cameraInputRef.current?.click()}>
                      <Camera className="mr-2 size-4" /> {t.takePhoto}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => galleryInputRef.current?.click()}>
                      <ImagePlus className="mr-2 size-4" /> {t.uploadPhoto}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setStoreOpen(true)}>
                      <Plug className="mr-2 size-4" /> {t.connect}
                      <ArrowUpRight className="ml-auto size-4 text-muted-foreground" />
                    </DropdownMenuItem>
                    {mode === "zakat" && zakatScope === "firm" ? (
                      <DropdownMenuItem onSelect={() => setFirmPickerOpen(true)}>
                        <Building2 className="mr-2 size-4" />
                        {activeFirm ? `Firm: ${activeFirm.name}` : t.chooseFirm}
                      </DropdownMenuItem>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Antigravity-style mode selector */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={t.selectModeLabel}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-2.5 text-[12.5px] font-medium text-foreground transition-colors hover:bg-accent"
                    >
                      <ActiveModeIcon className="size-3.5 text-primary" />
                      <span>{activeMode.label}</span>
                      <ChevronDown className="size-3.5 text-muted-foreground" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-72 rounded-xl p-1">
                    <DropdownMenuLabel className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      {t.selectModeLabel}
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {MODES.map((m) => {
                      const ItemIcon = MODE_ICONS[m.value];
                      const localized = t.modes[m.value];
                      const selected = mode === m.value;
                      return (
                        <DropdownMenuItem
                          key={m.value}
                          onSelect={() => switchMode(m.value)}
                          className={cn(
                            "flex items-start gap-2.5 rounded-lg px-2.5 py-2",
                            selected && "bg-accent/60",
                          )}
                        >
                          <ItemIcon className="mt-0.5 size-4 shrink-0 text-primary" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[13px] font-medium">{localized.label}</span>
                              <span className="font-arabic text-[11px] text-muted-foreground">
                                {localized.arabic}
                              </span>
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-muted-foreground">
                              {localized.blurb}
                            </p>
                          </div>
                          {selected ? (
                            <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                          ) : null}
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>

                <Button
                  type="button"
                  size="icon"
                  variant={mentionState ? "secondary" : "ghost"}
                  className="size-8 rounded-full"
                  aria-label={t.mentionBooksTitle}
                  title={t.selectBookHint}
                  onClick={openMentionPicker}
                >
                  <AtSign className="size-4" />
                </Button>
              </div>

              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={dictating ? "Stop dictation" : "Dictate your question"}
                  aria-pressed={dictating}
                  disabled={transcribing}
                  onClick={() => void toggleDictation()}
                  className={cn(
                    "size-8 rounded-full",
                    dictating && "border-2 border-foreground text-foreground hover:bg-surface",
                  )}
                >
                  {transcribing ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : dictating ? (
                    <Square className="size-3 fill-current" />
                  ) : (
                    <Mic className="size-4" />
                  )}
                </Button>
                {busy ? (
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    className="size-8 rounded-full"
                    aria-label="Stop"
                    onClick={() => abortRef.current?.abort()}
                  >
                    <Square className="size-3.5" />
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    size="icon"
                    className="size-8 rounded-full"
                    aria-label="Send"
                    disabled={!input.trim()}
                  >
                    <ArrowUp className="size-4" />
                  </Button>
                )}
              </div>
            </div>
          </div>
          <p className="mt-2 text-center text-[11px] leading-relaxed text-muted-foreground">
            {t.disclaimer}
          </p>
        </form>
      </div>

      <McpStoreDialog open={storeOpen} onOpenChange={setStoreOpen} />

      <FirmPickerDialog
        open={firmPickerOpen}
        onOpenChange={setFirmPickerOpen}
        onSelect={(firm) => {
          setActiveFirm(firm);
          setZakatScope("firm");
          toast.success(`Firm zakat for ${firm.name}`);
        }}
      />
    </div>
  );
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 align-middle" aria-label="Generating answer">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="size-1.5 animate-bounce rounded-full bg-primary/70"
          style={{ animationDelay: `${i * 160}ms`, animationDuration: "1s" }}
        />
      ))}
    </span>
  );
}

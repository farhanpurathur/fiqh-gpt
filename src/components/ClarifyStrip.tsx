import { ChevronLeft, ChevronRight, Pencil, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { ClarifyAnswers, ClarifyField, ClarifySpec } from "@/lib/clarify";
import { cn } from "@/lib/utils";

/**
 * The ask-back strip: sits directly on top of the message box and interviews
 * the user one short question at a time — numbered options, keyboard
 * navigation, or a typed answer — so the mas'ala can be narrowed down before
 * the library is consulted.
 */
export function ClarifyStrip({
  spec,
  onSubmit,
  onSkip,
}: {
  spec: ClarifySpec;
  onSubmit: (answers: ClarifyAnswers) => void;
  onSkip: () => void;
}) {
  const fields = spec.fields;
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<ClarifyAnswers>({});
  const [cursor, setCursor] = useState(0);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const field = fields[Math.min(index, fields.length - 1)] as ClarifyField;
  const options = field.options ?? [];
  const isChoice = field.type === "single" || field.type === "multi";
  const chosen = useMemo(() => {
    const value = answers[field.id];
    return Array.isArray(value) ? value : value ? [String(value)] : [];
  }, [answers, field.id]);

  useEffect(() => {
    setCursor(0);
    setTyping(!isChoice);
    setDraft("");
  }, [index, isChoice]);

  useEffect(() => {
    if (typing) inputRef.current?.focus();
    else rootRef.current?.focus();
  }, [typing, index]);

  function finish(next: ClarifyAnswers) {
    if (index + 1 < fields.length) {
      setAnswers(next);
      setIndex(index + 1);
      return;
    }
    onSubmit(next);
  }

  function pick(value: string) {
    if (field.type === "multi") {
      const list = chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value];
      setAnswers((prev) => ({ ...prev, [field.id]: list }));
      return;
    }
    finish({ ...answers, [field.id]: value });
  }

  function submitTyped() {
    const text = draft.trim();
    if (!text) return;
    if (field.type === "multi") {
      finish({ ...answers, [field.id]: [...chosen, text] });
      return;
    }
    finish({ ...answers, [field.id]: text });
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (!isChoice || typing) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCursor((c) => (c + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setCursor((c) => (c - 1 + options.length) % options.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const option = options[cursor];
      if (option) pick(option.value);
    } else if (/^[1-9]$/.test(event.key)) {
      const option = options[Number(event.key) - 1];
      if (option) {
        event.preventDefault();
        pick(option.value);
      }
    }
  }

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="mb-2 overflow-hidden rounded-2xl border border-border bg-surface outline-none"
    >
      <div className="flex items-center gap-2 border-b border-border/70 px-3 py-2">
        <p className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{field.label}</p>
        {fields.length > 1 ? (
          <div className="flex items-center gap-1 text-[12px] text-muted-foreground">
            <button
              type="button"
              aria-label="Previous question"
              disabled={index === 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="rounded p-0.5 hover:text-foreground disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <span>
              {index + 1} of {fields.length}
            </span>
            <button
              type="button"
              aria-label="Next question"
              disabled={index + 1 >= fields.length}
              onClick={() => setIndex((i) => Math.min(fields.length - 1, i + 1))}
              className="rounded p-0.5 hover:text-foreground disabled:opacity-40"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        ) : null}
        <button
          type="button"
          aria-label="Skip these questions"
          onClick={onSkip}
          className="rounded p-0.5 text-muted-foreground hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {field.help ? (
        <p className="px-3 pt-2 text-[12px] text-muted-foreground">{field.help}</p>
      ) : null}

      {isChoice ? (
        <ul className="py-1">
          {options.map((option, i) => {
            const active = i === cursor && !typing;
            const selected = chosen.includes(option.value);
            return (
              <li key={option.value}>
                <button
                  type="button"
                  onMouseEnter={() => {
                    setCursor(i);
                    setTyping(false);
                  }}
                  onClick={() => pick(option.value)}
                  className={cn(
                    "flex w-full items-center gap-2.5 px-3 py-2 text-start text-[13.5px] transition-colors",
                    active ? "bg-primary/10" : "hover:bg-primary/5",
                    selected ? "text-primary" : "",
                  )}
                >
                  <span className="grid size-5 shrink-0 place-items-center rounded bg-background text-[11px] text-muted-foreground">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {option.label}
                    {option.hint ? (
                      <span className="text-muted-foreground"> — {option.hint}</span>
                    ) : null}
                  </span>
                  {active ? <ChevronRight className="size-4 text-primary" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="flex items-center gap-2 px-3 pb-2 pt-1">
        {typing ? (
          <input
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                submitTyped();
              }
              if (event.key === "Escape" && isChoice) setTyping(false);
            }}
            inputMode={field.type === "number" ? "decimal" : "text"}
            placeholder={
              field.placeholder ??
              (field.type === "number"
                ? `Type a number${field.unit ? ` in ${field.unit}` : ""}`
                : "Type your answer")
            }
            className="min-w-0 flex-1 bg-transparent py-1 text-[13.5px] outline-none placeholder:text-muted-foreground"
          />
        ) : (
          <button
            type="button"
            onClick={() => setTyping(true)}
            className="flex min-w-0 flex-1 items-center gap-2.5 py-1 text-start text-[13.5px] text-muted-foreground hover:text-foreground"
          >
            <Pencil className="size-3.5" /> Something else
          </button>
        )}

        {field.type === "multi" && chosen.length > 0 ? (
          <Button size="sm" onClick={() => finish({ ...answers, [field.id]: chosen })}>
            Continue
          </Button>
        ) : typing && draft.trim() ? (
          <Button size="sm" onClick={submitTyped}>
            Send
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={onSkip}>
            Skip
          </Button>
        )}
      </div>

      <p className="border-t border-border/70 px-3 py-1.5 text-center text-[11px] text-muted-foreground">
        {isChoice
          ? "↑↓ to navigate · Enter to select · or type your own answer"
          : "Enter to send this detail"}
      </p>
    </div>
  );
}

import { Brain, Check, ChevronDown, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export type ThinkState = {
  /** Index of the step currently running. */
  stage: number;
  /** Characters of answer streamed so far (drives the final step's progress). */
  chars: number;
  /** Custom step labels; defaults to the fiqh reasoning pipeline. */
  steps?: string[];
  /** Set once the answer finished, so the log can settle at 100%. */
  done?: boolean;
};

const DEFAULT_STEPS = [
  "Reading the mas'ala",
  "Searching the uploaded kithabs",
  "Weighing the schools' positions",
  "Composing the answer",
];

/** Percentage each step has reached when it starts. */
function stageFloor(index: number, total: number) {
  return Math.round((index / total) * 100);
}

export function ThinkingLog({ state }: { state: ThinkState }) {
  const steps = state.steps ?? DEFAULT_STEPS;
  const [open, setOpen] = useState(true);
  const [creep, setCreep] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const startRef = useRef(Date.now());

  // Slow creep inside the active step so the bar never looks frozen.
  useEffect(() => {
    setCreep(0);
  }, [state.stage]);

  useEffect(() => {
    if (state.done) return;
    const id = window.setInterval(() => {
      setCreep((c) => Math.min(0.85, c + 0.035));
      setElapsed(Math.round((Date.now() - startRef.current) / 1000));
    }, 400);
    return () => window.clearInterval(id);
  }, [state.done]);

  const total = steps.length;
  const isLast = state.stage >= total - 1;
  const span = 100 / total;
  const inner = isLast
    ? Math.min(0.95, state.chars / 2200)
    : creep;
  const percent = state.done
    ? 100
    : Math.min(99, Math.round(stageFloor(state.stage, total) + span * inner));

  return (
    <div className="rounded-2xl border border-border bg-gradient-to-br from-surface to-card/60 p-3 shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 text-start"
      >
        <span className="relative flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10">
          <span
            className={cn(
              "absolute inset-0 rounded-full bg-primary/20",
              !state.done && "animate-ping",
            )}
          />
          <Brain className="relative size-4 text-primary" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="text-[13px] font-semibold tracking-tight">
              {state.done ? "Thinking complete" : "Extended thinking"}
            </span>
            <span className="text-[11px] tabular-nums text-muted-foreground">
              {elapsed}s
            </span>
          </span>
          <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">
            {state.done ? "Answer grounded in the cited passages" : steps[Math.min(state.stage, total - 1)]}
          </span>
        </span>
        <span className="text-[13px] font-semibold tabular-nums text-primary">{percent}%</span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
        />
      </button>

      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-border">
        <div
          className="h-full rounded-full bg-gradient-to-r from-primary/60 to-primary transition-all duration-500 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>

      {open ? (
        <ol className="mt-3 space-y-1.5 border-t border-border/60 pt-2.5">
          {steps.map((label, index) => {
            const complete = state.done || index < state.stage;
            const active = !state.done && index === state.stage;
            return (
              <li
                key={label}
                className={cn(
                  "flex items-center gap-2 text-[12.5px] transition-opacity",
                  complete && "text-muted-foreground",
                  active && "font-medium text-foreground",
                  !complete && !active && "text-muted-foreground/50",
                )}
              >
                {complete ? (
                  <Check className="size-3.5 shrink-0 text-primary" />
                ) : active ? (
                  <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" />
                ) : (
                  <span className="size-3.5 shrink-0 rounded-full border border-current opacity-40" />
                )}
                <span className="truncate">{label}</span>
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}

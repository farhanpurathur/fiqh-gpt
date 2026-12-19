import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, CornerDownLeft, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";

import { cn } from "@/lib/utils";

export const Route = createFileRoute("/inaguration")({
  head: () => ({
    meta: [
      { title: "Inauguration — Fiqh GPT" },
      {
        name: "description",
        content:
          "Official inauguration of Fiqh GPT — a Shafi'i Mas'ala, Faraid, and Zakat research assistant.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: InagurationPage,
});

const RUB_EL_HIZB_PATH =
  "m24 5 5.6 5.6h7.8v7.8L43 24l-5.6 5.6v7.8h-7.8L24 43l-5.6-5.6h-7.8v-7.8L5 24l5.6-5.6v-7.8h7.8Z";
const INNER_DIAMOND_PATH = "m24 15 9 9-9 9-9-9Z";

const AMBIENT_MOTES: Array<{
  left: string;
  top: string;
  size: number;
  dur: string;
  delay: string;
  drift: string;
  opacity: string;
  gold: boolean;
}> = [
  {
    left: "11%",
    top: "78%",
    size: 4,
    dur: "11s",
    delay: "0s",
    drift: "18px",
    opacity: "0.55",
    gold: true,
  },
  {
    left: "21%",
    top: "64%",
    size: 3,
    dur: "9.5s",
    delay: "1.4s",
    drift: "-14px",
    opacity: "0.45",
    gold: false,
  },
  {
    left: "30%",
    top: "86%",
    size: 5,
    dur: "13s",
    delay: "0.7s",
    drift: "22px",
    opacity: "0.4",
    gold: true,
  },
  {
    left: "42%",
    top: "72%",
    size: 3,
    dur: "10.5s",
    delay: "2.8s",
    drift: "-12px",
    opacity: "0.5",
    gold: false,
  },
  {
    left: "58%",
    top: "82%",
    size: 4,
    dur: "12s",
    delay: "1.1s",
    drift: "16px",
    opacity: "0.48",
    gold: true,
  },
  {
    left: "69%",
    top: "68%",
    size: 3,
    dur: "8.8s",
    delay: "3.2s",
    drift: "-18px",
    opacity: "0.42",
    gold: false,
  },
  {
    left: "78%",
    top: "80%",
    size: 5,
    dur: "12.5s",
    delay: "0.3s",
    drift: "-16px",
    opacity: "0.5",
    gold: true,
  },
  {
    left: "88%",
    top: "70%",
    size: 3,
    dur: "10s",
    delay: "2.1s",
    drift: "12px",
    opacity: "0.45",
    gold: false,
  },
  {
    left: "16%",
    top: "40%",
    size: 3,
    dur: "11.5s",
    delay: "3.8s",
    drift: "10px",
    opacity: "0.32",
    gold: true,
  },
  {
    left: "84%",
    top: "38%",
    size: 3,
    dur: "10.8s",
    delay: "2.4s",
    drift: "-10px",
    opacity: "0.32",
    gold: true,
  },
  {
    left: "49%",
    top: "90%",
    size: 4,
    dur: "14s",
    delay: "1.9s",
    drift: "8px",
    opacity: "0.38",
    gold: false,
  },
  {
    left: "63%",
    top: "34%",
    size: 3,
    dur: "9.2s",
    delay: "4.1s",
    drift: "14px",
    opacity: "0.3",
    gold: true,
  },
];

const LAUNCH_SPARKS: Array<{
  angle: number;
  distance: number;
  size: number;
  rot: number;
  gold: boolean;
}> = Array.from({ length: 24 }, (_, idx) => {
  const angle = (idx * 360) / 24 + (idx % 2 === 0 ? 0 : 7);
  const distance = 150 + (idx % 3) * 75 + (idx % 4) * 18;
  const size = idx % 3 === 0 ? 11 : idx % 2 === 0 ? 8 : 6;
  return {
    angle,
    distance,
    size,
    rot: idx % 2 === 0 ? 180 : -135,
    gold: idx % 2 === 0,
  };
});

const PILLARS: Array<{ label: string; arabic: string }> = [
  { label: "Mas'ala", arabic: "مسألة" },
  { label: "Faraid", arabic: "فرائض" },
  { label: "Zakat", arabic: "زكاة" },
];

function InagurationPage() {
  const navigate = useNavigate();
  const [launching, setLaunching] = useState(false);
  const launchingRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const triggerLaunch = useCallback(() => {
    if (launchingRef.current) return;
    launchingRef.current = true;
    setLaunching(true);

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      void navigate({ to: "/" });
      return;
    }

    timerRef.current = window.setTimeout(() => {
      void navigate({ to: "/" });
    }, 950);
  }, [navigate]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Enter") return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.repeat) return;
      event.preventDefault();
      triggerLaunch();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [triggerLaunch]);

  return (
    <main
      className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 py-12 text-[#f6f3ea] select-none"
      style={{
        background: "linear-gradient(155deg, #061813 0%, #0b2b22 42%, #0e382c 68%, #071b16 100%)",
      }}
    >
      {/* Atmospheric emerald & gold backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 68% 54% at 50% 42%, rgba(52, 168, 130, 0.28) 0%, transparent 70%), radial-gradient(ellipse 48% 38% at 50% 62%, rgba(212, 171, 88, 0.22) 0%, transparent 72%), radial-gradient(ellipse 80% 60% at 15% 15%, rgba(212, 171, 88, 0.08) 0%, transparent 65%), radial-gradient(ellipse 80% 60% at 85% 85%, rgba(30, 120, 92, 0.22) 0%, transparent 65%)",
        }}
      />

      {/* Subtle architectural dot grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.34]"
        style={{
          backgroundImage: "radial-gradient(rgba(218, 181, 102, 0.28) 1px, transparent 1px)",
          backgroundSize: "32px 32px",
          maskImage: "radial-gradient(circle at 50% 46%, black 18%, transparent 74%)",
          WebkitMaskImage: "radial-gradient(circle at 50% 46%, black 18%, transparent 74%)",
        }}
      />

      {/* Counter-rotating geometric Islamic mandala rings */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
      >
        <svg
          viewBox="0 0 600 600"
          className="inaug-spin-slow h-[min(92vw,760px)] w-[min(92vw,760px)] text-emerald-300/[0.11]"
        >
          <circle cx="300" cy="300" r="286" fill="none" stroke="currentColor" strokeWidth="1" />
          <circle
            cx="300"
            cy="300"
            r="268"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.75"
            strokeDasharray="4 10"
          />
          <rect
            x="110"
            y="110"
            width="380"
            height="380"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
          />
          <rect
            x="110"
            y="110"
            width="380"
            height="380"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            transform="rotate(45 300 300)"
          />
        </svg>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
      >
        <svg
          viewBox="0 0 460 460"
          className="inaug-spin-reverse h-[min(76vw,560px)] w-[min(76vw,560px)] text-[#dfbc70]/[0.2]"
        >
          <circle cx="230" cy="230" r="220" fill="none" stroke="currentColor" strokeWidth="1" />
          <rect
            x="92"
            y="92"
            width="276"
            height="276"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            transform="rotate(22.5 230 230)"
          />
          <rect
            x="92"
            y="92"
            width="276"
            height="276"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            transform="rotate(67.5 230 230)"
          />
        </svg>
      </div>

      {/* Breathing center aura */}
      <div
        aria-hidden="true"
        className="inaug-breathe pointer-events-none absolute left-1/2 top-[44%] h-[360px] w-[360px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl sm:h-[460px] sm:w-[460px]"
        style={{
          background:
            "radial-gradient(circle, rgba(223, 188, 112, 0.28) 0%, rgba(45, 165, 128, 0.24) 46%, transparent 74%)",
        }}
      />

      {/* Ambient floating light motes */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {AMBIENT_MOTES.map((mote, index) => (
          <span
            key={index}
            className={cn(
              "inaug-mote absolute rounded-full",
              mote.gold ? "bg-[#e3c278]" : "bg-emerald-300",
            )}
            style={
              {
                left: mote.left,
                top: mote.top,
                width: mote.size,
                height: mote.size,
                "--mote-dur": mote.dur,
                "--mote-delay": mote.delay,
                "--mote-drift": mote.drift,
                "--mote-opacity": mote.opacity,
              } as CSSProperties
            }
          />
        ))}
      </div>

      {/* Ceremonial corner flourishes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-5 top-5 h-10 w-10 border-l-2 border-t-2 border-[#dfbc70]/55 sm:left-8 sm:top-8 sm:h-14 sm:w-14"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-5 top-5 h-10 w-10 border-r-2 border-t-2 border-[#dfbc70]/55 sm:right-8 sm:top-8 sm:h-14 sm:w-14"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-5 left-5 h-10 w-10 border-b-2 border-l-2 border-[#dfbc70]/55 sm:bottom-8 sm:left-8 sm:h-14 sm:w-14"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-5 right-5 h-10 w-10 border-b-2 border-r-2 border-[#dfbc70]/55 sm:bottom-8 sm:right-8 sm:h-14 sm:w-14"
      />

      {/* Main ceremonial centerpiece */}
      <section
        aria-label="Fiqh GPT Inauguration"
        className={cn(
          "relative z-10 flex w-full max-w-3xl flex-col items-center text-center transition-all duration-700 ease-out",
          launching && "scale-[1.045] opacity-20 blur-[2px]",
        )}
      >
        {/* Bismillah header with gold hairlines */}
        <div className="inaug-rise flex items-center gap-4" style={{ animationDelay: "0.08s" }}>
          <span
            aria-hidden="true"
            className="hidden h-px w-14 bg-gradient-to-r from-transparent to-[#dfbc70]/85 sm:block"
          />
          <p
            lang="ar"
            dir="rtl"
            className="font-arabic text-xl tracking-normal text-[#f2ebd9] sm:text-2xl"
          >
            بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
          </p>
          <span
            aria-hidden="true"
            className="hidden h-px w-14 bg-gradient-to-l from-transparent to-[#dfbc70]/85 sm:block"
          />
        </div>

        {/* Animated Rub el Hizb Brand Medallion */}
        <div
          className="inaug-rise relative mt-8 flex items-center justify-center sm:mt-10"
          style={{ animationDelay: "0.2s" }}
        >
          {/* Ambient concentric ripple rings */}
          <span
            aria-hidden="true"
            className="inaug-pulse-ring absolute h-28 w-28 rounded-full border border-[#dfbc70]/55 sm:h-36 sm:w-36"
          />
          <span
            aria-hidden="true"
            className="inaug-pulse-ring absolute h-28 w-28 rounded-full border border-emerald-300/40 sm:h-36 sm:w-36"
            style={{ animationDelay: "1.8s" }}
          />

          <div className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-[26%] border border-[#dfbc70]/60 bg-[#05120e] shadow-[0_20px_64px_-12px_rgba(16,185,129,0.4)] ring-1 ring-emerald-300/20 sm:h-28 sm:w-28">
            {/* Specular sheen */}
            <span
              aria-hidden="true"
              className="inaug-shimmer pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-transparent via-white/25 to-transparent"
            />
            <svg
              viewBox="0 0 48 48"
              className="relative h-14 w-14 sm:h-16 sm:w-16"
              role="img"
              aria-label="Fiqh GPT emblem"
            >
              <path
                d={RUB_EL_HIZB_PATH}
                fill="none"
                stroke="#f6f3ea"
                strokeWidth="1.6"
                strokeLinejoin="round"
                className="inaug-draw-outer"
              />
              <path
                d={INNER_DIAMOND_PATH}
                fill="none"
                stroke="#e3c278"
                strokeWidth="1.6"
                strokeLinejoin="round"
                className="inaug-draw-inner"
              />
            </svg>
          </div>
        </div>

        {/* Inauguration badge */}
        <div
          className="inaug-rise mt-7 inline-flex items-center gap-2 rounded-full border border-[#dfbc70]/50 bg-[#061813]/70 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#efe7d3] shadow-sm backdrop-blur-sm sm:mt-8"
          style={{ animationDelay: "0.42s" }}
        >
          <span aria-hidden="true" className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#e3c278] opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#e3c278]" />
          </span>
          Official Inauguration
        </div>

        {/* Hero title */}
        <h1
          className="inaug-rise font-display mt-5 bg-clip-text text-[clamp(3.15rem,9.5vw,6.25rem)] font-bold leading-[1.02] tracking-[-0.03em] text-transparent sm:mt-6"
          style={{
            animationDelay: "0.56s",
            backgroundImage: "linear-gradient(135deg, #fffdf8 0%, #99e2c8 48%, #e6c67c 100%)",
          }}
        >
          Fiqh GPT
        </h1>

        {/* Concise subtitle */}
        <p
          className="inaug-rise mt-4 max-w-xl text-balance text-[15px] leading-relaxed text-[#c6d6cf] sm:text-[17px]"
          style={{ animationDelay: "0.72s" }}
        >
          Shafi&apos;i Mas&apos;ala, Faraid &amp; Zakat research assistant grounded directly in the
          classical Arabic kithabs.
        </p>

        {/* Three domain pillars */}
        <div
          className="inaug-rise mt-6 flex flex-wrap items-center justify-center gap-2.5 sm:mt-7"
          style={{ animationDelay: "0.86s" }}
        >
          {PILLARS.map((pillar) => (
            <span
              key={pillar.label}
              className="inline-flex items-center gap-2 rounded-full border border-[#dfbc70]/25 bg-[#08221b]/65 px-3.5 py-1.5 text-xs font-medium text-[#f2eee2] shadow-xs backdrop-blur-sm"
            >
              <span>{pillar.label}</span>
              <span aria-hidden="true" className="h-3 w-px bg-[#dfbc70]/30" />
              <span lang="ar" dir="rtl" className="font-arabic text-sm leading-none text-[#e3c278]">
                {pillar.arabic}
              </span>
            </span>
          ))}
        </div>

        {/* Primary inauguration launch button */}
        <div
          className="inaug-rise mt-10 flex flex-col items-center gap-3.5 sm:mt-11"
          style={{ animationDelay: "1.02s" }}
        >
          <button
            type="button"
            disabled={launching}
            onClick={triggerLaunch}
            className="group relative inline-flex h-14 items-center gap-3 overflow-hidden rounded-full border border-[#e6c67c]/75 bg-gradient-to-r from-[#1a6c54] via-[#207c61] to-[#1a6c54] px-9 text-[15.5px] font-semibold tracking-wide text-[#fffdf8] shadow-[0_18px_50px_-10px_rgba(22,163,118,0.5)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#f0d693] hover:shadow-[0_24px_60px_-8px_rgba(223,188,112,0.42)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e6c67c] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b2b22] active:translate-y-0 active:scale-[0.98] disabled:cursor-wait sm:px-11 sm:text-base"
          >
            {/* Moving specular light sweep */}
            <span
              aria-hidden="true"
              className="inaug-shimmer pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-white/30 to-transparent"
            />
            <Sparkles className="relative h-4.5 w-4.5 text-[#f0d693] transition-transform duration-300 group-hover:rotate-12 group-hover:scale-110" />
            <span className="relative">{launching ? "Opening Fiqh GPT…" : "Launch Fiqh GPT"}</span>
            <ArrowRight className="relative h-4.5 w-4.5 transition-transform duration-300 group-hover:translate-x-1" />
          </button>

          <p className="inline-flex items-center gap-1.5 text-xs text-[#b8cbc3]">
            <span>Click the button or press</span>
            <kbd className="inline-flex items-center gap-1 rounded-md border border-[#dfbc70]/35 bg-[#08221b]/80 px-2 py-0.5 font-sans text-[11px] font-semibold text-[#f5efdf] shadow-xs">
              <CornerDownLeft className="h-3 w-3 text-[#e3c278]" />
              Enter
            </kbd>
            <span>to enter</span>
          </p>
        </div>
      </section>

      {/* Celebratory radial burst + luminous veil on launch */}
      {launching ? (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
          <div className="absolute left-1/2 top-1/2">
            <span className="inaug-burst-ring absolute -left-24 -top-24 h-48 w-48 rounded-full border-2 border-[#e6c67c]/90" />
            <span
              className="inaug-burst-ring absolute -left-24 -top-24 h-48 w-48 rounded-full border-2 border-emerald-300/80"
              style={{ animationDelay: "0.12s" }}
            />
            {LAUNCH_SPARKS.map((spark, idx) => {
              const rad = (spark.angle * Math.PI) / 180;
              const tx = `${Math.round(Math.cos(rad) * spark.distance)}px`;
              const ty = `${Math.round(Math.sin(rad) * spark.distance)}px`;
              return (
                <span
                  key={idx}
                  className={cn(
                    "inaug-spark absolute rounded-[2px]",
                    spark.gold ? "bg-[#e6c67c]" : "bg-emerald-300",
                  )}
                  style={
                    {
                      width: spark.size,
                      height: spark.size,
                      "--tx": tx,
                      "--ty": ty,
                      "--rot": `${spark.rot}deg`,
                    } as CSSProperties
                  }
                />
              );
            })}
          </div>
          <div
            className="inaug-flash absolute inset-0"
            style={{
              background:
                "radial-gradient(circle at 50% 50%, rgba(230, 198, 124, 0.45) 0%, #0b2b22 65%, var(--background) 100%)",
            }}
          />
        </div>
      ) : null}
    </main>
  );
}

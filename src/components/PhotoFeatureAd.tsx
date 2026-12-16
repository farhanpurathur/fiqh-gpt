import { Camera, Sparkles } from "lucide-react";

/**
 * Animated advertisement for the new photo (camera) feature: a picture travels
 * from the camera to FiqhGPT, which replies with a ruling. Pure SVG + CSS, no
 * runtime animation library.
 */
export function PhotoFeatureAd({ onTry }: { onTry?: () => void }) {
  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-primary/30 bg-gradient-to-br from-surface via-card to-card p-4 text-start">
      <div className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-primary/10 blur-2xl" />
      <div className="flex items-start gap-3">
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <Camera className="size-4.5" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="text-sm font-semibold">Ask about a photo</h2>
            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
              New
            </span>
          </div>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Capture or upload a picture — an ingredient list, a garment, a contract, a piece of
            jewellery — and ask what the sharia ruling is. Sharia questions only.
          </p>
        </div>
      </div>

      <AdAnimation />

      {onTry ? (
        <button
          type="button"
          onClick={onTry}
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-[13px] font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          <Sparkles className="size-3.5" /> Try it with a photo
        </button>
      ) : null}

      <style>{`
        @keyframes fiqh-ad-shot { 0%,12% { opacity:0 } 18% { opacity:1 } 100% { opacity:1 } }
        @keyframes fiqh-ad-fly {
          0%,18% { transform: translate(0,0) scale(1); opacity:0 }
          24% { opacity:1 }
          55% { transform: translate(96px,0) scale(.82); opacity:1 }
          70%,100% { transform: translate(96px,0) scale(.82); opacity:0 }
        }
        @keyframes fiqh-ad-pulse { 0%,55% { opacity:.25; r:16 } 70% { opacity:.6; r:22 } 100% { opacity:.25; r:16 } }
        @keyframes fiqh-ad-reply { 0%,68% { opacity:0; transform: translateY(6px) } 80%,100% { opacity:1; transform: translateY(0) } }
        @keyframes fiqh-ad-line { 0%,74% { width:0 } 88%,100% { width:100% } }
        @keyframes fiqh-ad-flash { 0%,14% { opacity:0 } 16% { opacity:.85 } 22%,100% { opacity:0 } }
        @media (prefers-reduced-motion: reduce) {
          .fiqh-ad * { animation: none !important; opacity: 1 !important; }
        }
      `}</style>
    </div>
  );
}

function AdAnimation() {
  const loop = "4.8s cubic-bezier(.4,0,.2,1) infinite";
  return (
    <div className="fiqh-ad mt-3 rounded-xl border border-border bg-background/60 p-3">
      <svg viewBox="0 0 260 96" className="h-24 w-full" role="img" aria-label="A photo is sent to FiqhGPT, which replies with a ruling">
        {/* camera / phone */}
        <rect x="8" y="18" width="46" height="60" rx="9" className="fill-surface stroke-border" strokeWidth="1.5" />
        <circle cx="31" cy="42" r="11" className="fill-none stroke-primary" strokeWidth="2" />
        <circle cx="31" cy="42" r="4.5" className="fill-primary/40" />
        <rect x="20" y="62" width="22" height="4" rx="2" className="fill-border" />
        <rect x="8" y="18" width="46" height="60" rx="9" className="fill-primary" style={{ animation: `fiqh-ad-flash ${loop}` }} />

        {/* travelling photo */}
        <g style={{ animation: `fiqh-ad-fly ${loop}` }}>
          <rect x="64" y="30" width="40" height="34" rx="6" className="fill-card stroke-primary/60" strokeWidth="1.5" />
          <path d="M68 58l10-12 8 9 5-5 9 8v2a2 2 0 0 1-2 2H70a2 2 0 0 1-2-2z" className="fill-primary/35" />
          <circle cx="76" cy="40" r="3.5" className="fill-primary/70" />
        </g>

        {/* dotted path */}
        <path d="M58 48H168" className="stroke-border" strokeWidth="1.5" strokeDasharray="4 5" />

        {/* assistant orb */}
        <circle cx="186" cy="48" r="16" className="fill-primary/15" style={{ animation: `fiqh-ad-pulse ${loop}` }} />
        <circle cx="186" cy="48" r="11" className="fill-primary/80" />
        <path d="M181 48l4 4 7-8" className="stroke-primary-foreground" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />

        {/* reply bubble */}
        <g style={{ animation: `fiqh-ad-reply ${loop}` }}>
          <rect x="208" y="26" width="46" height="44" rx="8" className="fill-card stroke-border" strokeWidth="1.5" />
          <rect x="215" y="36" width="32" height="4" rx="2" className="fill-primary/70" />
          <rect x="215" y="46" width="24" height="4" rx="2" className="fill-muted-foreground/40" />
          <rect x="215" y="56" width="28" height="4" rx="2" className="fill-muted-foreground/40" />
        </g>
      </svg>
      <div className="mt-2 h-0.5 w-full overflow-hidden rounded-full bg-border">
        <div className="h-full bg-primary" style={{ animation: `fiqh-ad-line ${loop}` }} />
      </div>
    </div>
  );
}

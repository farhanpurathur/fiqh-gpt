import mark from "@/assets/fiqhgpt-mark.svg";
import { cn } from "@/lib/utils";

export function BrandMark({ className, size = 32 }: { className?: string; size?: number }) {
  return (
    <img
      src={mark}
      alt="FiqhGPT"
      width={size}
      height={size}
      className={cn("shrink-0 select-none rounded-[22%]", className)}
      style={{ width: size, height: size }}
    />
  );
}

export function BetaTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "rounded-full border border-primary/40 bg-primary/10 px-1.5 py-[1px] text-[9px] font-semibold uppercase tracking-[0.12em] text-primary",
        className,
      )}
    >
      Beta
    </span>
  );
}

export function BrandLockup({ subtitle }: { subtitle?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark size={30} />
      <div className="leading-tight">
        <div className="flex items-center gap-1.5">
          <span className="font-display text-[15px] font-semibold tracking-tight">FiqhGPT</span>
          <BetaTag />
        </div>
        {subtitle ? <div className="text-[11px] text-muted-foreground">{subtitle}</div> : null}
      </div>
    </div>
  );
}

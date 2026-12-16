import { useEffect, useRef, useState } from "react";

/**
 * Sound-wave bars driven by the live microphone signal, so the movement on
 * screen matches exactly what the microphone is picking up.
 */
const BAR_COUNT = 56;
const SILENT = new Array<number>(BAR_COUNT).fill(0);

export function DictationWave({ getLevels }: { getLevels?: () => number[] }) {
  const [levels, setLevels] = useState<number[]>(SILENT);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    if (!getLevels) return;
    const tick = () => {
      setLevels(getLevels());
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [getLevels]);

  return (
    <div className="flex flex-1 items-center gap-2 px-2 py-2">
      <div className="flex h-6 flex-1 items-center gap-[3px] overflow-hidden">
        {levels.map((level, index) => (
          <span
            key={index}
            className="w-[2px] shrink-0 rounded-full bg-foreground/70 transition-[height] duration-75 ease-out"
            style={{ height: `${3 + level * 21}px` }}
          />
        ))}
      </div>
      <span className="shrink-0 text-[12px] font-medium text-muted-foreground">Dictating…</span>
    </div>
  );
}

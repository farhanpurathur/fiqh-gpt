import { Check, ChevronDown, Languages } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LANGUAGES } from "@/lib/fiqh-options";
import { useLanguage } from "@/lib/i18n";

export function LanguageSelect() {
  const { lang, setLang, t } = useLanguage();
  const active = LANGUAGES.find((l) => l.value === lang) ?? LANGUAGES[0]!;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t.languageLabel}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-accent"
        >
          <Languages className="size-3.5 text-muted-foreground" />
          <span>{active.nativeLabel}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48 rounded-xl p-1">
        <DropdownMenuLabel className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {t.languageLabel}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {LANGUAGES.map((item) => {
          const selected = item.value === lang;
          return (
            <DropdownMenuItem
              key={item.value}
              onSelect={() => setLang(item.value)}
              className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[13px]"
            >
              <span className="flex items-baseline gap-2">
                <span className="font-medium">{item.nativeLabel}</span>
                {item.nativeLabel !== item.label ? (
                  <span className="text-[11px] text-muted-foreground">{item.label}</span>
                ) : null}
              </span>
              {selected ? <Check className="size-3.5 text-primary" /> : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

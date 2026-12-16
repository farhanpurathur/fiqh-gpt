import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Building2,
  Ghost,
  History,
  LogIn,
  LogOut,
  Menu,
  MessageSquarePlus,
  Monitor,
  Moon,
  Palette,
  PanelLeftClose,
  Settings,
  Shield,
  Sun,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { BrandLockup, BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth, useIsAdmin } from "@/hooks/useAuth";
import { useRealtime } from "@/hooks/useRealtime";
import { supabase } from "@/integrations/supabase/client";
import { deleteConversation, listConversations } from "@/lib/chat.functions";
import { modeLabel } from "@/lib/fiqh-options";
import { cn } from "@/lib/utils";

type ThemeMode = "system" | "dark" | "light";

function applyTheme(mode: ThemeMode) {
  let isDark: boolean;
  if (mode === "system") {
    isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  } else {
    isDark = mode === "dark";
  }
  document.documentElement.classList.toggle("dark", isDark);
}

function storedTheme(): ThemeMode {
  if (typeof window === "undefined") return "system";
  const stored = window.localStorage.getItem("fiqhgpt-theme");
  return stored === "dark" || stored === "light" || stored === "system" ? stored : "system";
}

function useTheme() {
  const [mode, setMode] = useState<ThemeMode>(storedTheme);
  useEffect(() => {
    const next = storedTheme();
    setMode(next);
    applyTheme(next);
  }, []);
  useEffect(() => {
    if (mode !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => applyTheme("system");
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [mode]);
  const change = (next: ThemeMode) => {
    setMode(next);
    applyTheme(next);
    window.localStorage.setItem("fiqhgpt-theme", next);
  };
  return { mode, change };
}

function ConversationList({
  activeId,
  onNavigate,
}: {
  activeId?: string | undefined;
  onNavigate?: (() => void) | undefined;
}) {
  const fetchConversations = useServerFn(listConversations);
  const removeConversation = useServerFn(deleteConversation);
  const queryClient = useQueryClient();
  const router = useRouter();
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ["conversations"],
    queryFn: () => fetchConversations(),
  });

  useRealtime("conversations", ["conversations"], () => {
    void queryClient.invalidateQueries({ queryKey: ["conversations"] });
  });

  if (isLoading) {
    return <p className="px-3 py-2 text-xs text-muted-foreground">Loading your chats…</p>;
  }
  if (!data || data.length === 0) {
    return (
      <p className="px-3 py-2 text-xs text-muted-foreground">
        Your saved chats will appear here.
      </p>
    );
  }

  return (
    <ul className="space-y-0.5">
      {data.map((c) => (
        <li key={c.id} className="group relative">
          <Link
            to="/c/$conversationId"
            params={{ conversationId: c.id }}
            onClick={onNavigate}
            className={cn(
              "block truncate rounded-lg px-3 py-2 pr-9 text-sm transition-colors hover:bg-sidebar-accent",
              activeId === c.id && "bg-sidebar-accent font-medium",
            )}
          >
            <span className="mr-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
              {modeLabel(c.mode)}
            </span>
            {c.title}
          </Link>
          <button
            type="button"
            aria-label={`Delete ${c.title}`}
            onClick={async (event) => {
              event.preventDefault();
              try {
                await removeConversation({ data: { id: c.id } });
                await queryClient.invalidateQueries({ queryKey: ["conversations"] });
                if (activeId === c.id) navigate({ to: "/" });
                else router.invalidate();
              } catch (error) {
                toast.error((error as Error).message);
              }
            }}
            className="absolute right-1.5 top-1.5 rounded-md p-1.5 text-muted-foreground opacity-0 transition-opacity hover:bg-background hover:text-destructive focus:opacity-100 group-hover:opacity-100"
          >
            <Trash2 className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function SidebarBody({
  activeId,
  onNavigate,
  collapsed = false,
  onToggle,
}: {
  activeId?: string | undefined;
  onNavigate?: (() => void) | undefined;
  collapsed?: boolean;
  onToggle?: (() => void) | undefined;
}) {
  const { user } = useAuth();
  const isAdmin = useIsAdmin(user?.id);
  const { mode, change } = useTheme();
  const navigate = useNavigate();

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex items-center justify-between gap-2 px-3 py-3.5">
        <Link to="/" onClick={onNavigate} className="flex min-w-0 items-center">
          {collapsed ? (
            <BrandMark size={28} />
          ) : (
            <BrandLockup subtitle="Fiqh research assistant" />
          )}
        </Link>
        <Button
          variant="ghost"
          size="icon"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={onToggle}
          className="hidden shrink-0 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground md:inline-flex"
        >
          {collapsed ? <Menu className="size-5" /> : <PanelLeftClose className="size-5" />}
        </Button>
      </div>

      {!collapsed ? (
        <>
          <div className="space-y-1 px-2">
            <button
              type="button"
              onClick={() => {
                onNavigate?.();
                void navigate({ to: "/", search: { n: Date.now() } });
              }}
              className="flex w-full items-center gap-2 rounded-lg border border-sidebar-border px-3 py-2 text-sm font-medium transition-colors hover:bg-sidebar-accent"
            >
              <MessageSquarePlus className="size-4" /> New chat
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigate?.();
                void navigate({ to: "/", search: { temporary: true, n: Date.now() } });
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
            >
              <Ghost className="size-4" /> Temporary chat
            </button>
            {user ? (
              <>
                <Link
                  to="/council"
                  onClick={onNavigate}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
                >
                  <History className="size-4" /> My fatwa cases
                </Link>
                <Link
                  to="/firm"
                  onClick={onNavigate}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
                >
                  <Building2 className="size-4" /> Firm workspace
                </Link>
              </>
            ) : null}
          </div>

          <div className="mt-4 flex-1 overflow-y-auto px-2 pb-4">
            {user ? (
              <>
                <p className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Your chats
                </p>
                <ConversationList activeId={activeId} onNavigate={onNavigate} />
              </>
            ) : (
              <div className="rounded-xl border border-sidebar-border p-3 text-xs leading-relaxed text-muted-foreground">
                Sign in to keep your chats. Without an account every chat is temporary and disappears
                when you leave.
              </div>
            )}
          </div>

          <div className="space-y-1 border-t border-sidebar-border p-2">
            {isAdmin ? (
              <Link
                to="/admin"
                onClick={onNavigate}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-sidebar-accent"
              >
                <Shield className="size-4" /> Admin & library
              </Link>
            ) : null}
            <Link
              to="/library"
              onClick={onNavigate}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-sidebar-accent"
            >
              <BookOpen className="size-4" /> Reference books
            </Link>
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Settings"
                    className="flex items-center justify-center rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                  >
                    <Settings className="size-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="end" className="w-56">
                  <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
                    {user.email}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => navigate({ to: "/settings" })}>
                    <User className="size-4" /> Personal data
                  </DropdownMenuItem>
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <Palette className="size-4" /> Appearance
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-44">
                      <DropdownMenuRadioGroup
                        value={mode}
                        onValueChange={(v) => change(v as ThemeMode)}
                      >
                        {([
                          { key: "system", label: "System", Icon: Monitor },
                          { key: "dark", label: "Dark", Icon: Moon },
                          { key: "light", label: "Light", Icon: Sun },
                        ] as const).map(({ key, label, Icon }) => (
                          <DropdownMenuRadioItem key={key} value={key}>
                            <Icon className="size-4" /> {label}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={async () => {
                      await supabase.auth.signOut();
                      navigate({ to: "/" });
                    }}
                  >
                    <LogOut className="size-4" /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Link
                to="/auth"
                onClick={onNavigate}
                className="flex items-center gap-2 rounded-lg bg-sidebar-primary px-3 py-2 text-sm font-medium text-sidebar-primary-foreground transition-opacity hover:opacity-90"
              >
                <LogIn className="size-4" /> Sign in / create account
              </Link>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function AppShell({
  children,
  activeConversationId,
}: {
  children: ReactNode;
  activeConversationId?: string | undefined;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background">
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="fixed left-2 top-2 z-40 md:hidden"
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-[290px] p-0">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SidebarBody
            activeId={activeConversationId}
            onNavigate={() => setMobileOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <aside
        className={cn(
          "hidden shrink-0 border-r border-sidebar-border transition-[width] duration-200 md:block",
          collapsed ? "w-[60px]" : "w-[272px]",
        )}
      >
        <SidebarBody
          activeId={activeConversationId}
          collapsed={collapsed}
          onToggle={() => setCollapsed((v) => !v)}
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <main className="min-h-0 flex-1">{children}</main>
      </div>
    </div>
  );
}

import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Loader2, Plug, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  STORE_APPS,
  connectStoreApp,
  disconnectStoreApp,
  listStoreConnections,
  type StoreApp,
} from "@/lib/mcp-store.functions";
import { supabase } from "@/integrations/supabase/client";

/**
 * App store: connect outside apps (MCP servers) to your own account, with the
 * address and access token stored per user.
 */
export function McpStoreDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const listFn = useServerFn(listStoreConnections);
  const connectFn = useServerFn(connectStoreApp);
  const disconnectFn = useServerFn(disconnectStoreApp);

  const [selected, setSelected] = useState<StoreApp | null>(null);
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");

  const { data: session } = useQuery({
    queryKey: ["auth-session"],
    queryFn: async () => (await supabase.auth.getSession()).data.session,
    enabled: open,
    retry: false,
  });
  const signedIn = Boolean(session);

  const connections = useQuery({
    queryKey: ["mcp-connections"],
    queryFn: listFn,
    enabled: open && signedIn,
    retry: false,
  });

  const connect = useMutation({
    mutationFn: (input: { appId: string; name: string; url: string; token: string }) =>
      connectFn({ data: input }),
    onSuccess: (result) => {
      toast.success(`Connected — ${result.toolCount} action(s) available.`);
      setSelected(null);
      setUrl("");
      setToken("");
      void queryClient.invalidateQueries({ queryKey: ["mcp-connections"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => disconnectFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Disconnected.");
      void queryClient.invalidateQueries({ queryKey: ["mcp-connections"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const connected = connections.data ?? [];

  function pick(app: StoreApp) {
    setSelected(app);
    setUrl(app.url);
    setToken("");
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setSelected(null);
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {selected ? (
              <button
                type="button"
                aria-label="Back to all apps"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-surface hover:text-foreground"
              >
                <ArrowLeft className="size-4" />
              </button>
            ) : (
              <Plug className="size-4 text-primary" />
            )}
            {selected ? `Connect ${selected.label}` : "Connect an app"}
          </DialogTitle>
          <DialogDescription>
            {selected
              ? selected.blurb
              : "Link an outside app to your account so it can be used in your questions."}
          </DialogDescription>
        </DialogHeader>

        {!signedIn ? (
          <p className="text-sm text-muted-foreground">
            Sign in to connect your apps to your account.
          </p>
        ) : selected ? (
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              connect.mutate({ appId: selected.id, name: selected.label, url, token });
            }}
          >
            <label className="grid gap-1 text-[13px]">
              <span className="text-muted-foreground">App address</span>
              <Input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://…"
                required
              />
            </label>
            <label className="grid gap-1 text-[13px]">
              <span className="text-muted-foreground">
                {selected.tokenHint ?? "Access token"}
              </span>
              <Input
                value={token}
                onChange={(event) => setToken(event.target.value)}
                type="password"
                placeholder="Paste your token"
                autoComplete="off"
              />
            </label>
            <Button type="submit" disabled={connect.isPending}>
              {connect.isPending ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <Plug className="mr-2 size-4" />
              )}
              Connect
            </Button>
          </form>
        ) : (
          <div className="grid max-h-80 gap-2 overflow-y-auto">
            {STORE_APPS.map((app) => {
              const live = connected.find((row) => row.app_id === app.id);
              return (
                <div
                  key={app.id}
                  className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-sm font-medium">
                      {app.label}
                      {live ? <Check className="size-3.5 text-primary" /> : null}
                    </p>
                    <p className="text-[12px] text-muted-foreground">
                      {live ? `Connected · ${live.tool_count} action(s)` : app.blurb}
                    </p>
                  </div>
                  {live ? (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Disconnect ${app.label}`}
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(live.id)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  ) : (
                    <Button type="button" size="sm" variant="outline" onClick={() => pick(app)}>
                      Connect
                    </Button>
                  )}
                </div>
              );
            })}
            {connections.isError ? (
              <p className="text-[12px] text-muted-foreground">
                Couldn't load your connected apps. Please try again.
              </p>
            ) : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

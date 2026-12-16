import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Building2, Settings, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { listFirms, type Firm } from "@/lib/firm.functions";
import { supabase } from "@/integrations/supabase/client";

/**
 * Shown when the user picks "Firm" in zakat: choose which firm this chat is
 * about, or go and manage the firm settings.
 */
export function FirmPickerDialog({
  open,
  onOpenChange,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (firm: Firm) => void;
}) {
  const navigate = useNavigate();
  const listFirmsFn = useServerFn(listFirms);
  const { data: session, isLoading: sessionLoading } = useQuery({
    queryKey: ["auth-session"],
    queryFn: async () => (await supabase.auth.getSession()).data.session,
    enabled: open,
    retry: false,
  });
  const signedIn = Boolean(session);
  const { data: firms, isLoading, isError } = useQuery({
    queryKey: ["firms"],
    queryFn: listFirmsFn,
    enabled: open && signedIn,
    retry: false,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="size-4 text-primary" /> Choose a firm
          </DialogTitle>
          <DialogDescription>
            Business zakat is calculated per firm. Pick the one this chat is about.
          </DialogDescription>
        </DialogHeader>

        <div className="grid max-h-72 gap-2 overflow-y-auto">
          {sessionLoading || (signedIn && isLoading) ? (
            <p className="text-sm text-muted-foreground">Loading your firms…</p>
          ) : !signedIn ? (
            <p className="text-sm text-muted-foreground">
              Sign in to use firm zakat, then pick your firm here.
            </p>
          ) : isError ? (
            <p className="text-sm text-muted-foreground">
              Couldn't load your firms. Please try again.
            </p>
          ) : (firms ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              You have no firm yet. Create one in the firm settings.
            </p>
          ) : (
            (firms ?? []).map((firm) => (
              <button
                key={firm.id}
                type="button"
                onClick={() => {
                  onSelect(firm);
                  onOpenChange(false);
                }}
                className="rounded-xl border border-border bg-card px-3 py-2.5 text-start transition-colors hover:border-primary/50 hover:bg-surface"
              >
                <p className="text-sm font-medium">{firm.name}</p>
                <p className="text-[12px] text-muted-foreground">
                  {firm.business_type} · {firm.currency}
                </p>
              </button>
            ))
          )}
        </div>

        <div className="mt-1 grid gap-2">
          <Button
            variant="outline"
            onClick={() => {
              onOpenChange(false);
              void navigate({ to: "/firm" });
            }}
          >
            <Settings className="mr-2 size-4" /> Manage firm settings
          </Button>
          {(firms ?? []).length === 0 ? (
            <Button
              onClick={() => {
                onOpenChange(false);
                void navigate({ to: "/firm" });
              }}
            >
              <Plus className="mr-2 size-4" /> Create a firm
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

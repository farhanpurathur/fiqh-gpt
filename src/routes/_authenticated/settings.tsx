import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Brain, Plus, Trash2, Pencil, Check, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  getMemoryState,
  setMemoryConsent,
  saveMemoryFact,
  updateMemoryFact,
  deleteMemoryFact,
  clearMemory,
  type MemoryFact,
} from "@/lib/memory.functions";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    titles: ["Personal data", "FiqhGPT"],
    meta: [
      {
        name: "description",
        content:
          "Manage your personal intelligence data — the facts FiqhGPT remembers to personalize your chats.",
      },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const queryClient = useQueryClient();
  const fetchState = useServerFn(getMemoryState);
  const updateConsent = useServerFn(setMemoryConsent);
  const addFact = useServerFn(saveMemoryFact);
  const editFact = useServerFn(updateMemoryFact);
  const removeFact = useServerFn(deleteMemoryFact);
  const wipe = useServerFn(clearMemory);

  const queryKey = ["memory-state"];
  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: () => fetchState({ data: undefined }),
  });

  const consent = data?.enabled ?? null;
  const facts = data?.facts ?? ([] as MemoryFact[]);

  const [newLabel, setNewLabel] = useState("");
  const [newValue, setNewValue] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  const consentMutation = useMutation({
    mutationFn: (enabled: boolean) => updateConsent({ data: { enabled } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
      toast.success("Preference saved.");
    },
    onError: () => toast.error("Could not save that preference."),
  });

  const addMutation = useMutation({
    mutationFn: () =>
      addFact({ data: { label: newLabel, value: newValue, category: null } }),
    onSuccess: () => {
      setNewLabel("");
      setNewValue("");
      void queryClient.invalidateQueries({ queryKey });
      toast.success("Saved.");
    },
    onError: () => toast.error("Could not save that fact."),
  });

  const editMutation = useMutation({
    mutationFn: () => editFact({ data: { id: editingId!, value: editValue } }),
    onSuccess: () => {
      setEditingId(null);
      void queryClient.invalidateQueries({ queryKey });
      toast.success("Updated.");
    },
    onError: () => toast.error("Could not update that fact."),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => removeFact({ data: { id } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
      toast.success("Removed.");
    },
    onError: () => toast.error("Could not remove that fact."),
  });

  const clearMutation = useMutation({
    mutationFn: () => wipe({ data: undefined }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
      toast.success("All personal data cleared.");
    },
    onError: () => toast.error("Could not clear your data."),
  });

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-2xl px-4 py-8">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Brain className="size-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Personal data</h1>
            <p className="text-[13px] text-muted-foreground">
              What FiqhGPT remembers about you to personalize your chats.
            </p>
          </div>
        </div>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-base">Personal intelligence</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[14px] font-medium">Remember my details</p>
                <p className="mt-1 text-[13px] text-muted-foreground">
                  When on, FiqhGPT learns durable facts from your chats — like your school of
                  thought, location, or prayer habits — and uses them to tailor later answers.
                </p>
              </div>
              <Switch
                checked={consent === true}
                disabled={consentMutation.isPending || isLoading}
                onCheckedChange={(checked) => consentMutation.mutate(checked)}
              />
            </div>

            <Separator />

            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[13px] font-medium">Clear everything</p>
                <p className="text-[12px] text-muted-foreground">
                  Remove every stored fact. You can turn the feature back on anytime.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={clearMutation.isPending || facts.length === 0}
                onClick={() => clearMutation.mutate()}
              >
                <Trash2 className="mr-1.5 size-4" /> Clear all
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">Saved facts</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {isLoading ? (
              <p className="text-[13px] text-muted-foreground">Loading…</p>
            ) : facts.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">
                Nothing saved yet. Add a fact below, or switch on personal intelligence and it
                will be gathered from your chats automatically.
              </p>
            ) : (
              <ul className="space-y-2">
                {facts.map((f) => (
                  <li
                    key={f.id}
                    className="flex items-start gap-3 rounded-xl border border-border bg-card p-3"
                  >
                    {editingId === f.id ? (
                      <>
                        <Input
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="h-8 flex-1"
                          autoFocus
                        />
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          aria-label="Save"
                          disabled={editMutation.isPending}
                          onClick={() => editMutation.mutate()}
                        >
                          <Check className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          aria-label="Cancel"
                          onClick={() => setEditingId(null)}
                        >
                          <X className="size-4" />
                        </Button>
                      </>
                    ) : (
                      <>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium">{f.label}</p>
                          <p className="truncate text-[13px] text-muted-foreground">{f.value}</p>
                          {f.category ? (
                            <span className="mt-1 inline-block rounded-full bg-surface px-2 py-0.5 text-[11px] text-muted-foreground">
                              {f.category}
                            </span>
                          ) : null}
                        </div>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8 shrink-0"
                          aria-label="Edit"
                          onClick={() => {
                            setEditingId(f.id);
                            setEditValue(f.value);
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8 shrink-0 text-muted-foreground hover:text-destructive"
                          aria-label="Delete"
                          disabled={deleteMutation.isPending}
                          onClick={() => deleteMutation.mutate(f.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <Separator />

            <div className="space-y-2">
              <Label className="text-[13px]">Add a fact manually</Label>
              <div className="flex items-center gap-2">
                <Input
                  placeholder="Label (e.g. madhhab)"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  className="h-9"
                />
                <Input
                  placeholder="Value (e.g. Shafi'i)"
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  className="h-9"
                />
                <Button
                  size="sm"
                  disabled={addMutation.isPending || !newLabel.trim() || !newValue.trim()}
                  onClick={() => addMutation.mutate()}
                >
                  <Plus className="mr-1 size-4" /> Add
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Loader2, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { insertBoardSchema, type InsertBoard, type BoardState } from "@shared/schema";
import { nanoid } from 'nanoid';

interface CreateBlueprintDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId?: number;
}

type Mode = 'blank' | 'describe';

const STATE_OPTIONS: { value: BoardState; label: string; hint: string }[] = [
  { value: 'current', label: 'Current state', hint: 'How the journey works today' },
  { value: 'future', label: 'Future state', hint: 'An experience you are proposing' },
];

// Shared look for this dialog, matching the app's Bauhaus cards and buttons:
// 2px reef-slate outlines, hard offset shadows, uppercase bold labels.
const FIELD_CLASS =
  "rounded border-2 border-ds-line-strong bg-ds-surface text-[15px] text-ds-ink placeholder:text-ds-ink-muted focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:border-ds-accent focus-visible:shadow-[2px_2px_0px_0px_var(--ds-accent)] transition-shadow";
const LABEL_CLASS = "block text-xs font-black uppercase tracking-widest text-ds-ink";
const PRIMARY_BUTTON_CLASS =
  "bg-ds-accent text-ds-accent-contrast disabled:opacity-100 disabled:bg-ds-sunken disabled:text-ds-ink-muted disabled:border-ds-line disabled:shadow-none";

function StatePicker({ value, onChange, disabled }: { value: BoardState; onChange: (v: BoardState) => void; disabled?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Blueprint state">
      {STATE_OPTIONS.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className={`flex items-start gap-3 rounded border-2 px-3 py-2.5 text-left transition-all disabled:opacity-60 ${
              selected
                ? 'border-ds-accent bg-ds-accent-soft shadow-[3px_3px_0px_0px_var(--ds-accent)]'
                : 'border-ds-line-strong bg-ds-surface hover:bg-ds-hover'
            }`}
          >
            <span
              aria-hidden
              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                selected ? 'border-ds-accent' : 'border-ds-line-strong'
              }`}
            >
              {selected && <span className="h-2 w-2 rounded-full bg-ds-accent" />}
            </span>
            <span>
              <span className="block text-[15px] font-bold text-ds-ink">{opt.label}</span>
              <span className="block text-[13px] text-ds-ink-soft">{opt.hint}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function CreateBlueprintDialog({ open, onOpenChange, projectId }: CreateBlueprintDialogProps) {
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [mode, setMode] = useState<Mode>('blank');
  const [state, setState] = useState<BoardState>('current');
  const [description, setDescription] = useState('');
  const [aiName, setAiName] = useState('');

  const { data: aiStatus } = useQuery<{ available: boolean }>({
    queryKey: ['/api/ai/status'],
    queryFn: async () => {
      const res = await fetch('/api/ai/status', { credentials: 'include' });
      return res.ok ? res.json() : { available: false };
    },
    enabled: open,
    staleTime: 5 * 60 * 1000,
  });
  const aiAvailable = !!aiStatus?.available;

  const form = useForm<InsertBoard>({
    resolver: zodResolver(insertBoardSchema),
    defaultValues: {
      name: "",
      description: "",
      blocks: [],
      status: "draft",
      phases: [{
        id: nanoid(),
        name: 'Phase 1',
        columns: [{
          id: nanoid(),
          name: 'Step 1',
          image: undefined
        }]
      }],
      projectId: projectId || undefined
    },
  });

  const finish = (boardId: number) => {
    // Invalidate all boards queries to ensure the new blueprint appears
    queryClient.invalidateQueries({ queryKey: ['/api/boards'] });

    // Also invalidate project-specific queries if this is tied to a project
    if (projectId) {
      queryClient.invalidateQueries({ queryKey: ['/api/projects', projectId, 'boards'] });
      queryClient.invalidateQueries({ queryKey: ['/api/projects', projectId] });
    }

    onOpenChange(false);
    form.reset();
    setDescription('');
    setAiName('');
    setMode('blank');
    setState('current');
    navigate(`/board/${boardId}`);
  };

  const showError = (error: Error) => {
    toast({
      title: "Error",
      description: error.message,
      variant: "destructive",
    });
  };

  const createBlueprint = useMutation({
    mutationFn: async (data: InsertBoard) => {
      const response = await fetch("/api/boards", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...data,
          state,
          projectId: projectId || null
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        if (error.message?.includes("session format is outdated")) {
          throw new Error("Your account session is outdated. Please sign out and create a new account to continue.");
        }
        throw new Error(error.message || "Failed to create blueprint");
      }

      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Success",
        description: "Blueprint created successfully",
      });
      finish(data.id);
    },
    onError: showError,
  });

  const draftBlueprint = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/ai/blueprints", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: description,
          state,
          name: aiName.trim() || undefined,
          projectId: projectId || undefined,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || data.error || "Couldn't draft the blueprint");
      return data as { id: number };
    },
    onSuccess: (data) => finish(data.id),
    onError: showError,
  });

  const busy = createBlueprint.isPending || draftBlueprint.isPending;
  const tooShort = description.trim().length < 20;

  return (
    <Dialog open={open} onOpenChange={(next) => !draftBlueprint.isPending && onOpenChange(next)}>
      <DialogContent
        className={`gap-5 rounded border-2 border-ds-line-strong bg-ds-surface text-ds-ink shadow-[6px_6px_0px_0px_var(--ds-shadow)] sm:rounded [&>button:last-child]:opacity-100 [&>button:last-child]:text-ds-ink [&>button:last-child>svg]:h-5 [&>button:last-child>svg]:w-5 ${
          mode === 'describe' ? 'sm:max-w-2xl' : ''
        }`}
      >
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-ds-ink text-2xl font-black tracking-tight">Create New Blueprint</DialogTitle>
          <DialogDescription className="text-[15px] text-ds-ink-soft">
            {mode === 'describe'
              ? 'Describe the journey and AI drafts the blueprint for you to edit'
              : 'Create a new blueprint to design your workflow'}
          </DialogDescription>
        </DialogHeader>

        {aiAvailable && (
          <div className="flex rounded border-2 border-ds-line-strong bg-ds-sunken p-1" role="tablist">
            {([['blank', 'Start blank'], ['describe', 'Describe it']] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={mode === value}
                disabled={busy}
                onClick={() => setMode(value)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-sm px-3 py-2 text-xs font-black uppercase tracking-widest transition-colors ${
                  mode === value ? 'bg-ds-ink text-ds-surface' : 'text-ds-ink-soft hover:bg-ds-hover hover:text-ds-ink'
                }`}
              >
                {value === 'describe' && <Sparkles className="h-4 w-4" />}
                {label}
              </button>
            ))}
          </div>
        )}

        {mode === 'describe' && aiAvailable ? (
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!tooShort) draftBlueprint.mutate();
            }}
          >
            <StatePicker value={state} onChange={setState} disabled={busy} />

            <div className="space-y-2">
              <label htmlFor="ai-description" className={LABEL_CLASS}>
                {state === 'future' ? 'Describe the experience you want' : 'Describe how the journey works'}
              </label>
              <Textarea
                id="ai-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={busy}
                rows={8}
                maxLength={20000}
                placeholder={state === 'future'
                  ? 'Walk through the proposed journey step by step: what the customer does, what happens behind the scenes, and what should be different from today.'
                  : 'Walk through the journey step by step, or paste interview notes, support tickets or part of a spec. Mention problems customers run into.'}
                className={`${FIELD_CLASS} resize-y leading-relaxed`}
              />
              <div className="flex items-start gap-2.5 rounded border-2 border-[color:var(--ds-ai-line)] bg-[color:var(--ds-ai-bg)] px-3 py-2.5 text-[13px] leading-snug text-ds-ink-soft">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--ds-ai-fg)]" aria-hidden />
                <p>
                  Problems your text describes become <strong className="font-bold text-ds-ink">friction cards</strong>. Anything the AI infers becomes a <strong className="font-bold text-ds-ink">hypothesis</strong> or <strong className="font-bold text-ds-ink">question</strong>, and every AI card is tagged until someone edits it.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="ai-name" className={LABEL_CLASS}>
                Name <span className="font-bold normal-case tracking-normal text-ds-ink-muted">(optional)</span>
              </label>
              <Input
                id="ai-name"
                value={aiName}
                onChange={(e) => setAiName(e.target.value)}
                disabled={busy}
                placeholder="Leave blank and AI will suggest one"
                className={`${FIELD_CLASS} h-11`}
              />
            </div>

            <div className="flex items-center justify-end gap-3 border-t-2 border-ds-line pt-5">
              <span className="mr-auto text-[13px] text-ds-ink-soft" aria-live="polite">
                {draftBlueprint.isPending
                  ? 'This usually takes 20–40 seconds…'
                  : tooShort
                    ? 'Add a few sentences to get started'
                    : ''}
              </span>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={busy}
                className="bg-ds-surface text-ds-ink"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={busy || tooShort}
                className={PRIMARY_BUTTON_CLASS}
              >
                {draftBlueprint.isPending ? (
                  <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Drafting…</>
                ) : (
                  <><Sparkles className="mr-2 h-4 w-4" />Draft blueprint</>
                )}
              </Button>
            </div>
          </form>
        ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit((data) => createBlueprint.mutate(data))} className="space-y-5">
              <StatePicker value={state} onChange={setState} disabled={busy} />

              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={LABEL_CLASS}>Name</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Enter blueprint name"
                        className={`${FIELD_CLASS} h-11`}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={LABEL_CLASS}>
                      Description <span className="font-bold normal-case tracking-normal text-ds-ink-muted">(optional)</span>
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="What is this blueprint about?"
                        value={field.value || ''}
                        onChange={field.onChange}
                        className={`${FIELD_CLASS} h-11`}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex justify-end gap-3 border-t-2 border-ds-line pt-5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={busy}
                  className="bg-ds-surface text-ds-ink"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={busy}
                  className={PRIMARY_BUTTON_CLASS}
                >
                  {createBlueprint.isPending ? "Creating..." : "Create Blueprint"}
                </Button>
              </div>
            </form>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}

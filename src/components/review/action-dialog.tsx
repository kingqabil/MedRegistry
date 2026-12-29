"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FormAlert, Textarea } from "@/components/ui/form";

/**
 * Focused decision dialog used for approve / reject / suspend / reopen and
 * qualification review. Keeps note state local and surfaces server errors.
 */
export function ActionDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  confirmVariant = "default",
  requireNote = false,
  noteLabel = "Reason",
  noteHint,
  minNote = 5,
  notePlaceholder,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  confirmVariant?: "default" | "destructive" | "accent";
  requireNote?: boolean;
  noteLabel?: string;
  noteHint?: string;
  minNote?: number;
  notePlaceholder?: string;
  onConfirm: (note: string) => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (open) {
      setNote("");
      setError(null);
      setPending(false);
    }
  }, [open]);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = note.trim();
    if (requireNote && trimmed.length < minNote) {
      setError(`Please provide at least ${minNote} characters.`);
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onConfirm(trimmed);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit}>
          {error ? <FormAlert tone="error" className="mb-4">{error}</FormAlert> : null}
          {requireNote ? (
            <Field label={noteLabel} htmlFor="action-dialog-note" hint={noteHint} error={error && note.trim().length < minNote ? error : undefined} required>
              <Textarea
                id="action-dialog-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={notePlaceholder}
                maxLength={500}
                autoFocus
              />
            </Field>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" variant={confirmVariant} disabled={pending}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

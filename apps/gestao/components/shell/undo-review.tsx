"use client";

import { useState } from "react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { undoPendingReview } from "@/app/(gestao)/review-actions";
import type { ReviewArea } from "@/lib/server/review-undo";
import { ActionDialog } from "./action-dialog";

export function UndoReview({ area, id }: { area: ReviewArea; id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        Desfazer
      </Button>
      {open && (
        <ActionDialog
          open={open}
          onOpenChange={setOpen}
          title="Desfazer alteração"
          description="A alteração só pode ser desfeita se houver dados suficientes para restaurar o estado anterior."
          action={undoPendingReview}
          submitLabel="Desfazer"
          hidden={{ area, id }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor={`undo-reason-${id}`}>Motivo</Label>
            <Input id={`undo-reason-${id}`} name="reason" maxLength={400} required />
          </div>
        </ActionDialog>
      )}
    </>
  );
}

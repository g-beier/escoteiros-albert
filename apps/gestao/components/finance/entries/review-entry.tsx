"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { IconBolt, IconCheck, IconFlag } from "@tabler/icons-react";
import { flagEntriesForReview, reviewEntries } from "@/app/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { Link } from "@geas/ui/components/link";
import { UndoReview } from "@/components/shell/undo-review";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Label } from "@geas/ui/components/label";
import { Textarea } from "@geas/ui/components/textarea";

/**
 * Aviso no lançamento para revisar: veio do registro rápido ou de um Colaborador (conferir e completar), ou alguém o
 * sinalizou com um motivo (065). O Editor marca como revisado.
 */
export function ReviewEntryNotice({
  entryId,
  note,
  canEdit,
}: {
  entryId: string;
  note?: string | null;
  canEdit: boolean;
}) {
  const [pending, startTransition] = useTransition();
  function review() {
    startTransition(async () => {
      const result = await reviewEntries([entryId]);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Lançamento marcado como revisado.");
    });
  }
  return (
    <div
      role="note"
      className="flex flex-wrap items-center gap-3 rounded-lg border border-caution/40 bg-caution-soft px-4 py-3 text-sm"
    >
      {note ? (
        <IconFlag className="size-5 shrink-0 text-caution" aria-hidden />
      ) : (
        <IconBolt className="size-5 shrink-0 text-caution" aria-hidden />
      )}
      {note ? (
        <p className="m-0 min-w-0 flex-1">
          <strong>Para revisar:</strong> <span className="whitespace-pre-line">{note}</span>
          <span className="block text-muted-foreground">
            Confira, corrija o que for preciso e marque como revisado. Quem sinalizou está no histórico.
          </span>
        </p>
      ) : (
        <p className="m-0 min-w-0 flex-1">
          <strong>Para revisar.</strong> Veio do registro rápido ou de um colaborador: confira valor, rubrica, conta e
          documento, complete o que faltar e marque como revisado.
        </p>
      )}
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={review} disabled={pending}>
            <IconCheck data-icon="inline-start" /> {pending ? "Aceitando…" : "Aceitar"}
          </Button>
          <Link href="#corrigir-lancamento" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Corrigir
          </Link>
          <UndoReview area="finance" id={entryId} />
        </div>
      )}
    </div>
  );
}

/**
 * Diálogo "Sinalizar para revisar": motivo obrigatório; o lançamento (ou os selecionados, no lote do Administrador)
 * volta a ficar para revisar até um Editor marcar revisado.
 */
export function FlagReviewDialog({
  entryIds,
  open,
  onOpenChange,
  onFlagged,
}: {
  entryIds: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onFlagged?: (flagged: number) => void;
}) {
  const many = entryIds.length > 1;
  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={many ? `Sinalizar ${entryIds.length} lançamentos para revisar` : "Sinalizar para revisar"}
      description={
        many
          ? "Os lançamentos voltam a ficar para revisar, com este motivo, até um Editor do Financeiro marcar como revisados."
          : "O lançamento volta a ficar para revisar, com este motivo, até um Editor do Financeiro marcar como revisado."
      }
      submitLabel="Sinalizar"
      hidden={{}}
      action={async (_previous, formData) => {
        const result = await flagEntriesForReview(entryIds, formData.get("motivo"));
        if (result.error) return { error: result.error, field: result.field };
        onFlagged?.(result.flagged ?? 0);
        if (!many) return { success: "Lançamento sinalizado para revisar." };
        return {
          success: result.flagged
            ? `${result.flagged} ${result.flagged === 1 ? "lançamento sinalizado" : "lançamentos sinalizados"} para revisar.`
            : "Nada mudou: os selecionados já estavam para revisar com este motivo.",
        };
      }}
    >
      <div className="grid gap-1.5 sm:col-span-2" data-field="motivo">
        <Label htmlFor="flag-review-reason">Motivo</Label>
        <Textarea
          id="flag-review-reason"
          name="motivo"
          required
          maxLength={500}
          rows={3}
          placeholder="Ex.: valor não bate com a nota fiscal"
        />
      </div>
    </ActionDialog>
  );
}

/** Botão do lançamento (Colaborador ou mais) que abre o diálogo de sinalizar. */
export function FlagReviewButton({ entryId }: { entryId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <IconFlag data-icon="inline-start" /> Sinalizar para revisar…
      </Button>
      <FlagReviewDialog entryIds={[entryId]} open={open} onOpenChange={setOpen} />
    </>
  );
}

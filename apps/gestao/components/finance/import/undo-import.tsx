"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { IconArrowBackUp } from "@tabler/icons-react";
import { deleteStatementImport } from "@/app/(financeiro)/financeiro/extrato/importar/actions";
import { Button } from "@geas/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";

/** Desfaz uma importação inteira (ex.: extrato importado na conta errada). */
export function UndoImport({
  importId,
  fileName,
  lineCount,
}: {
  importId: string;
  fileName: string;
  lineCount: number;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const confirm = () =>
    startTransition(async () => {
      const result = await deleteStatementImport(importId);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success);
      setOpen(false);
    });
  return (
    <>
      <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
        <IconArrowBackUp data-icon="inline-start" /> Desfazer
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Desfazer esta importação?</DialogTitle>
            <DialogDescription>
              {lineCount === 1 ? "A linha" : `As ${lineCount} linhas`} de “{fileName}”{" "}
              {lineCount === 1 ? "sai" : "saem"} do extrato. As conciliações feitas com ela{lineCount === 1 ? "" : "s"}{" "}
              são desfeitas; os lançamentos continuam, só voltam a ficar pendentes. Use quando o extrato foi importado
              na conta errada ou para reimportar.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button variant="destructive-solid" disabled={pending} onClick={confirm}>
              {pending ? "Desfazendo…" : "Desfazer importação"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

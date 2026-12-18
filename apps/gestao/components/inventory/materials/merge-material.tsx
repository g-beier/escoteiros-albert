"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { IconArrowMerge } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@geas/ui/components/button";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { OptionCombobox } from "@geas/ui/components/option-controls";
import { mergeMaterials, type MaterialDuplicate } from "@/app/(inventario)/inventario/materiais/actions";
import { withBack } from "@/lib/inventory/material-list";
import type { MergeCandidate } from "@/lib/inventory/model";
import { TRACKING_LABELS } from "@/lib/inventory/vocabulary";

// Unificar materiais (o mesmo nome cadastrado duas vezes): o de `drop` passa para dentro de `keep`, com lotes e peças
// como estão, e é excluído. Confirmado sempre: não tem desfazer.

const stockLabel = (item: Pick<MergeCandidate, "tracking" | "quantity">) =>
  item.tracking === "unit" ? `${item.quantity} ${item.quantity === 1 ? "peça" : "peças"}` : `${item.quantity} un.`;

function useMerge(back?: string) {
  const router = useRouter();
  const [pending, start] = useTransition();
  // A confirmação fica fora da transição: dentro dela, o diálogo só apareceria quando a transição terminasse.
  async function merge(keep: { id: string; name: string }, drop: { id: string; name: string }, onDone?: () => void) {
    const ok = await confirmAction({
      title: `Unificar “${drop.name}” em “${keep.name}”?`,
      description: (
        <>
          Os lotes ou peças, as contagens e o histórico de “{drop.name}” passam para “{keep.name}”, como estão. O
          cadastro de “{keep.name}” (nome, família, descrição, mínimo) não muda e “{drop.name}” é excluído. Não dá para
          desfazer.
        </>
      ),
      confirmLabel: "Unificar",
      destructive: true,
    });
    if (!ok) return;
    start(async () => {
      const result = await mergeMaterials(keep.id, drop.id, back);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success);
      onDone?.();
      if (result.href) router.push(result.href);
    });
  }
  return { merge, pending };
}

/**
 * Abaixo do nome, quando ele já existe: unificar este material no existente (editando, mesmo controle, Editor) ou
 * abrir o existente (cadastrando). As mudanças do formulário não são gravadas ao unificar.
 */
export function DuplicateNotice({
  duplicate,
  material,
  back,
}: {
  duplicate: MaterialDuplicate;
  material?: { id: string; name: string };
  back?: string;
}) {
  const { merge, pending } = useMerge(back);
  const facts = [
    TRACKING_LABELS[duplicate.tracking],
    stockLabel(duplicate),
    duplicate.family_name,
    !duplicate.active && "inativo",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="-mt-2 grid gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm" role="status">
      <p className="m-0">
        <span className="font-medium">“{duplicate.name}”</span> <span className="text-muted-foreground">({facts})</span>
        {material
          ? duplicate.canMerge
            ? ". Se é o mesmo material, unifique: lotes, peças e histórico deste passam para ele."
            : `. ${duplicate.blocked ?? ""}`
          : ". Para registrar mais estoque, abra o existente e adicione lote ou peça nele."}
      </p>
      <div className="flex flex-wrap gap-2">
        {material && duplicate.canMerge && (
          <Button
            type="button"
            size="sm"
            disabled={pending}
            onClick={() => merge({ id: duplicate.id, name: duplicate.name }, material)}
          >
            <IconArrowMerge data-icon="inline-start" />
            {pending ? "Unificando…" : `Unificar em “${duplicate.name}”`}
          </Button>
        )}
        <Link
          href={withBack(`/inventario/materiais/${duplicate.id}`, back)}
          className="inline-flex h-7 items-center rounded-md border px-2.5 text-xs font-medium hover:bg-background"
        >
          Abrir “{duplicate.name}”
        </Link>
      </div>
    </div>
  );
}

/** Página do material (Editor): traz outro material de mesmo controle para dentro deste. */
export function MergeMaterialButton({
  material,
  candidates,
  back,
}: {
  material: { id: string; name: string };
  candidates: MergeCandidate[];
  back?: string;
}) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState("");
  const { merge, pending } = useMerge(back);
  const options = candidates.map((item) => ({
    value: item.id,
    label: item.name,
    detail: [stockLabel(item), item.family_name, !item.active && "inativo"].filter(Boolean).join(" · "),
  }));
  const pick = candidates.find((item) => item.id === chosen);
  if (!candidates.length) return null;
  return (
    <>
      <Button variant="outline" size="lg" onClick={() => setOpen(true)}>
        <IconArrowMerge data-icon="inline-start" /> Unificar…
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setChosen("");
        }}
      >
        <DialogContent className="w-[min(32rem,calc(100%-2rem))]">
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (pick) merge(material, { id: pick.id, name: pick.name }, () => setOpen(false));
            }}
          >
            <DialogHeader>
              <DialogTitle>Unificar em “{material.name}”</DialogTitle>
              <DialogDescription>
                Para o mesmo material cadastrado duas vezes. O escolhido passa para este, com lotes ou peças, contagens
                e histórico como estão, e é excluído.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-1.5">
              <Label htmlFor="merge-material">Material repetido</Label>
              <OptionCombobox
                id="merge-material"
                value={chosen}
                onValueChange={setChosen}
                options={options}
                placeholder="Buscar pelo nome"
                emptyText="Nenhum material com o mesmo controle."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={!pick || pending}>
                {pending ? "Unificando…" : "Unificar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

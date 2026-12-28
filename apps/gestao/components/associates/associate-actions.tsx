"use client";

import { upperCaseName } from "@geas/ui/lib/text";
import { useState } from "react";
import { IconArrowsExchange, IconChevronDown, IconLogin2, IconLogout2, IconTrash } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@geas/ui/components/dropdown-menu";
import { Input } from "@geas/ui/components/input";
import { Link } from "@geas/ui/components/link";
import { moveAssociate, rejoinAssociate, requestDeletion } from "@/app/(associados)/associados/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { useLastList } from "@/components/shell/last-list";
import {
  branchLabels,
  DELETION_DAYS,
  nextBranch,
  placementLabel,
  type AssociateProfile,
  type Placement,
  type ScoutBranch,
} from "@/lib/associates/model";
import { Field } from "./associate-form";
import { PlacementFields, PlacementSelect, type Catalog } from "./placement-select";

type Dialog = "passagem" | "reingressar" | "excluir" | null;

/**
 * Ações do detalhe: Passagem (só jovens, para o ramo seguinte) e Reingressar (desligado), cada uma num diálogo com
 * data; Desligar (ativo) abre o assistente de desligamento (/associados/desligamento). Corrigir ramo, seção ou equipe é na edição do cadastro, sem passagem no histórico. Excluir (`canDelete`): cadastro errado ou em duplicidade, com motivo; fica em quarentena antes de sumir de vez (018).
 */
export function AssociateActions({
  associate,
  catalog,
  today,
  canMove,
  canDelete,
}: {
  associate: AssociateProfile;
  catalog: Catalog;
  today: string;
  /** Passagem, desligamento e reingresso (`associados:movimentar`). */
  canMove: boolean;
  canDelete: boolean;
}) {
  const [open, setOpen] = useState<Dialog>(null);
  const list = useLastList("associados");
  const next = nextBranch(associate.branch);
  const onOpenChange = (value: boolean) => {
    if (!value) setOpen(null);
  };
  const hidden = { associateId: associate.id };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="lg" />}>
          Mais ações <IconChevronDown data-icon="inline-end" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {!canMove ? null : associate.active ? (
            <>
              {next && (
                <DropdownMenuItem onClick={() => setOpen("passagem")}>
                  <IconArrowsExchange aria-hidden /> Passagem
                </DropdownMenuItem>
              )}
              <DropdownMenuItem render={<Link href={`/associados/desligamento?id=${associate.id}`} />}>
                <IconLogout2 aria-hidden /> Desligar
              </DropdownMenuItem>
            </>
          ) : (
            <DropdownMenuItem onClick={() => setOpen("reingressar")}>
              <IconLogin2 aria-hidden /> Reingressar
            </DropdownMenuItem>
          )}
          {canDelete && (
            <>
              {canMove && <DropdownMenuSeparator />}
              <DropdownMenuItem variant="destructive" onClick={() => setOpen("excluir")}>
                <IconTrash aria-hidden /> Excluir
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {open === "passagem" && next && (
        <PassageDialog
          associateId={associate.id}
          name={associate.name}
          origin={placementLabel(associate)}
          next={next}
          catalog={catalog}
          today={today}
          onClose={() => setOpen(null)}
        />
      )}

      <ActionDialog
        open={open === "excluir"}
        onOpenChange={onOpenChange}
        title={`Excluir ${upperCaseName(associate.name)}`}
        action={requestDeletion}
        submitLabel="Excluir cadastro"
        hidden={{ ...hidden, voltar: list }}
        destructive
        description={
          <>
            Para cadastro errado ou em duplicidade (quem saiu do grupo se <strong>desliga</strong>). Some das telas
            agora e fica {DELETION_DAYS} dias em quarentena: até lá, dá para restaurar em Configurações › Excluídos;
            depois, é apagado de vez com funções, controle e vida escoteira.
          </>
        }
      >
        <Field id="delete-reason" label="Motivo" className="sm:col-span-2">
          <Input
            id="delete-reason"
            name="reason"
            required
            maxLength={200}
            placeholder="Ex.: cadastro em duplicidade de Ana Souza"
          />
        </Field>
      </ActionDialog>

      <ActionDialog
        open={open === "reingressar"}
        onOpenChange={onOpenChange}
        title={`Reingressar ${upperCaseName(associate.name)}`}
        action={rejoinAssociate}
        submitLabel="Reingressar"
        hidden={hidden}
        description={`Volta ao efetivo em ${placementLabel(associate)}. Para corrigir ramo, seção ou equipe, edite o cadastro depois.`}
      >
        <DateField id="rejoin-date" label="Data do reingresso" today={today} />
        <ReasonField id="rejoin-reason" />
      </ActionDialog>
    </>
  );
}

export function PassageDialog({
  associateId,
  name,
  origin,
  next,
  catalog,
  today,
  onClose,
}: {
  associateId: string;
  name: string;
  origin: string;
  next: ScoutBranch;
  catalog: Catalog;
  today: string;
  onClose: () => void;
}) {
  const [place, setPlace] = useState<Placement>({ branch: next, sectionId: "", patrolId: "" });
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Passagem"
      action={moveAssociate}
      submitLabel="Registrar passagem"
      hidden={{ associateId }}
      description={
        <>
          <strong>{upperCaseName(name)}</strong> · {origin} → {branchLabels[next]}. Informe a data em que ocorreu a
          passagem.
        </>
      }
    >
      <DateField id="move-date" label="Data da passagem" today={today} />
      <Field
        id="move-placement"
        label="Para"
        hint={next === "adulto" ? undefined : "Seção e equipe do novo ramo, se já souber."}
      >
        <PlacementSelect id="move-placement" catalog={catalog} value={place} only={next} onValueChange={setPlace} />
        <PlacementFields value={place} />
      </Field>
    </ActionDialog>
  );
}

function DateField({ id, label, today }: { id: string; label: string; today: string }) {
  return (
    <Field id={id} label={label}>
      <Input id={id} name="date" type="date" required max={today} defaultValue={today} className="num" />
    </Field>
  );
}

function ReasonField({ id }: { id: string }) {
  return (
    <Field id={id} label="Motivo (opcional)">
      <Input id={id} name="reason" maxLength={120} placeholder="Ex.: mudou de cidade" />
    </Field>
  );
}

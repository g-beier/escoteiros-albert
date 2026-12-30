"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition } from "react";
import { Link } from "@geas/ui/components/link";
import { clearLastList, writeLastList } from "@/components/shell/last-list";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  IconDots,
  IconFileDescription,
  IconFolderCheck,
  IconFolderExclamation,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import { deleteEntry, setSplitsFiled } from "@/app/actions";
import { Button, buttonVariants } from "@geas/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import { Badge } from "@geas/ui/components/badge";
import { ReviewDot } from "@geas/ui/components/review-dot";
import { cn } from "@geas/ui/lib/utils";
import { IssueDialog } from "@/components/finance/receipts/receipts";
import type { SplitRow } from "@/lib/finance/entry-rows";
import { idRange } from "@/lib/id-range";
import { receiptDefaults, type ReceiptDefaults } from "@/lib/finance/receipts";
import { RowActionsButton, type RowActionGroups } from "@/components/shell/row-actions";

/**
 * Mudanças já gravadas que a lista mostra sem recarregar as páginas carregadas. Chave: id do lançamento (campos do
 * lançamento) ou do rateio (rubrica e associado, no Detalhamento).
 */
export type EntryOverride = {
  filed?: boolean;
  deleted?: boolean;
  accountName?: string;
  reconciled?: boolean;
  reviewed?: boolean;
  paymentMethodName?: string;
  associateName?: string | null;
};
/** Linha marcada para ação em lote (lançamento em Movimentações, rateio no Detalhamento), com o que a barra precisa. */
export type SelectedEntry = {
  accountName?: string;
  reconciled?: boolean;
  amountCents?: number;
  /** Rateio (Detalhamento): o lançamento dele, para agrupar com os dados de um dos lançamentos. */
  entryId?: string;
  entryDate?: string;
  entryName?: string;
  paymentMethodName?: string;
};

type ReceiptTarget = { entryId: string; entryName: string; defaults: ReceiptDefaults };

type ListApi = {
  canEdit: boolean;
  /** Emitir recibo direto da lista. */
  canIssue: boolean;
  /** Ações em lote (marcar linhas): `financeiro:editar-em-lote`. */
  canBulk: boolean;
  canSelectSplits: boolean;
  overrides: Record<string, EntryOverride>;
  detailHref: (entryId: string) => string;
  requestDelete: (entryId: string) => void;
  requestReceipt: (target: ReceiptTarget) => void;
  toggleFiled: (entryId: string, filed: boolean, splitId: string) => void;
  busyEntryId: string | null;
  /** Seleção para ações em lote (quem revisa): lançamentos em Movimentações, rateios no Detalhamento. */
  selected: Map<string, SelectedEntry>;
  setSelected: (entries: [string, SelectedEntry][], on: boolean) => void;
  /** Marca uma linha; com `range` (Shift), todas desde a última clicada, na ordem da lista (`setListOrder`). */
  selectRow: (id: string, entry: SelectedEntry, on: boolean, range: boolean) => void;
  setListOrder: (entries: [string, SelectedEntry][]) => void;
  clearSelection: () => void;
  override: (entryId: string, patch: EntryOverride) => void;
  /** Sobe quando lançamentos são criados ou somem (agrupar, desagrupar): a lista recomeça da página nova do servidor. */
  listVersion: number;
  reloadList: () => void;
};

const EMPTY_SELECTION = new Map<string, SelectedEntry>();

const ListContext = createContext<ListApi | null>(null);

function useList() {
  const api = useContext(ListContext);
  if (!api) throw new Error("EntryListProvider ausente.");
  return api;
}

/** Ações rápidas da lista (documentos e exclusão) e links para a página de detalhes. */
/** `returnHref`: caminho da visão atual com os filtros, para os detalhes voltarem ao mesmo lugar. */
export function EntryListProvider({
  canEdit,
  canIssue,
  canBulk,
  returnHref,
  children,
}: {
  canEdit: boolean;
  /** Emitir recibo direto da lista. */
  canIssue: boolean;
  canBulk: boolean;
  returnHref: string;
  children: React.ReactNode;
}) {
  const [receipt, setReceipt] = useState<ReceiptTarget | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [busyEntryId, setBusyEntryId] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, EntryOverride>>({});
  // a seleção vale para a lista atual: trocar filtro, visão ou ordem começa uma seleção nova
  const [selection, setSelection] = useState<{ query: string; entries: Map<string, SelectedEntry> }>({
    query: returnHref,
    entries: new Map(),
  });
  const selected = selection.query === returnHref ? selection.entries : EMPTY_SELECTION;
  // linhas carregadas, na ordem mostrada, e a última caixa clicada: de onde parte o Shift+clique
  const listOrder = useRef<[string, SelectedEntry][]>([]);
  const lastClicked = useRef<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [listVersion, setListVersion] = useState(0);
  const override = (entryId: string, patch: EntryOverride) =>
    setOverrides((current) => ({ ...current, [entryId]: { ...current[entryId], ...patch } }));

  const api: ListApi = {
    canEdit,
    canIssue,
    canBulk,
    canSelectSplits: canEdit,
    overrides,
    busyEntryId,
    detailHref: (entryId) => `/financeiro/lancamentos/${entryId}`,
    requestDelete: (entryId) => setDeleteId(entryId),
    requestReceipt: setReceipt,
    selected,
    setSelected: (entries, on) =>
      setSelection((current) => {
        const next = new Map(current.query === returnHref ? current.entries : undefined);
        for (const [id, entry] of entries) {
          if (on) next.set(id, entry);
          else next.delete(id);
        }
        return { query: returnHref, entries: next };
      }),
    selectRow: (id, entry, on, range) => {
      const rows = new Map(listOrder.current);
      const ids = range ? idRange([...rows.keys()], lastClicked.current, id) : [id];
      lastClicked.current = id;
      api.setSelected(
        ids.map((other) => [other, rows.get(other) ?? entry]),
        on,
      );
    },
    setListOrder: (entries) => {
      listOrder.current = entries;
    },
    clearSelection: () => setSelection({ query: returnHref, entries: new Map() }),
    override,
    listVersion,
    // as linhas mudaram por inteiro: as marcas locais (overrides) não valem mais
    reloadList: () => {
      setOverrides({});
      setListVersion((v) => v + 1);
    },
    toggleFiled: (entryId, filed, splitId) => {
      setBusyEntryId(entryId);
      startTransition(async () => {
        const result = await setSplitsFiled([splitId], filed);
        if (result.error) toast.error(result.error);
        else api.reloadList();
        setBusyEntryId(null);
      });
    },
  };

  function confirmDelete() {
    if (!deleteId) return;
    const id = deleteId;
    startTransition(async () => {
      const result = await deleteEntry(id);
      if (result.error) toast.error(result.error);
      else {
        override(id, { deleted: true });
        toast.info("Lançamento excluído.");
      }
      setDeleteId(null);
    });
  }

  return (
    <ListContext.Provider value={api}>
      {children}
      {canIssue && receipt && <IssueDialog {...receipt} onClose={() => setReceipt(null)} onIssued={api.reloadList} />}
      {canEdit && (
        <Dialog
          open={deleteId !== null}
          onOpenChange={(open) => {
            if (!open) setDeleteId(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Excluir lançamento?</DialogTitle>
              <DialogDescription>
                O lançamento, todos os seus rateios e os anexos serão excluídos. A exclusão fica registrada na
                auditoria.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleteId(null)}>
                Cancelar
              </Button>
              <Button variant="destructive-solid" onClick={confirmDelete} disabled={pending}>
                {pending ? "Excluindo…" : "Excluir"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </ListContext.Provider>
  );
}

/** `variant`: primário nas listas do Financeiro (é a ação delas); secundário onde outra ação é a principal (Início). */
export function NewEntryButton({
  returnHref,
  variant = "default",
}: {
  returnHref: string;
  variant?: "default" | "outline";
}) {
  return (
    <Link
      href="/financeiro/lancamentos/novo"
      onClick={() => (returnHref ? writeLastList("lancamentos", returnHref) : clearLastList("lancamentos"))}
      className={buttonVariants({ variant, size: "lg" })}
    >
      <IconPlus data-icon="inline-start" /> Novo lançamento
    </Link>
  );
}

export function useEntryOverrides() {
  return useList().overrides;
}

export function useEntrySelection() {
  const { canBulk, canSelectSplits, selected, setSelected, selectRow, clearSelection, override, reloadList } =
    useList();
  return { canBulk, canSelectSplits, selected, setSelected, selectRow, clearSelection, override, reloadList };
}

/** A lista informa as linhas carregadas, na ordem mostrada, para o Shift+clique saber o que há no meio. */
export function useEntryListOrder(entries: [string, SelectedEntry][]) {
  const { setListOrder } = useList();
  useEffect(() => setListOrder(entries));
}

export function useEntryListVersion() {
  return useList().listVersion;
}

/** Abre os detalhes ao clicar, exceto quando o clique é em um controle interno ou seleciona texto. */
function useOpenOnClick(entryId: string) {
  const { detailHref } = useList();
  const router = useRouter();
  return (event: React.MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("a, button, label, [role=menuitem], [role=checkbox], input, select"))
      return;
    if (window.getSelection()?.toString()) return;
    router.push(detailHref(entryId));
  };
}

/** Linha clicável: abre os detalhes, exceto quando o clique é em um controle interno. */
export function EntryRow({
  entryId,
  className,
  children,
  ...props
}: { entryId: string; className?: string; children: React.ReactNode } & React.ComponentProps<"tr">) {
  const open = useOpenOnClick(entryId);
  return (
    <tr
      {...props}
      data-slot="table-row"
      className={cn("cursor-pointer border-b transition-colors hover:bg-accent/50", className)}
      onClick={open}
    >
      {children}
    </tr>
  );
}

/** Cartão clicável (telas estreitas): mesmo comportamento da linha da tabela. */
export function EntryCard({
  entryId,
  className,
  children,
  ...props
}: { entryId: string; className?: string; children: React.ReactNode } & React.ComponentProps<"li">) {
  const open = useOpenOnClick(entryId);
  return (
    <li {...props} className={cn("cursor-pointer transition-colors hover:bg-accent/50", className)} onClick={open}>
      {children}
    </li>
  );
}

/** Link acessível para os detalhes (alvo de teclado e leitores de tela). */
export function EntryLink({
  entryId,
  children,
  className,
  "aria-label": label,
}: {
  entryId: string;
  children: React.ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  const { detailHref } = useList();
  return (
    <Link
      href={detailHref(entryId)}
      aria-label={label}
      // O nome do lançamento se copia arrastando por cima (components/shell/app-interactions.tsx).
      data-copy
      draggable={false}
      className={cn("font-medium underline-offset-2 hover:underline focus-visible:underline", className)}
    >
      {children}
    </Link>
  );
}

/**
 * Marca do lançamento para revisar (registro rápido, quem lança sem revisar ou sinalizado): some ao marcar revisado na lista e
 * aparece ao sinalizar em lote, sem recarregar.
 */
/**
 * Selo "Revisar" de um lançamento para revisar. `compact` = só o ponto ao lado da data, para colunas estreitas de largura fixa
 * (a Data do Detalhamento quando a coluna Lançamento está escondida), onde o selo inteiro passaria por cima da
 * coluna seguinte.
 */
export function ReviewMark({ entryId, status, compact }: { entryId: string; status?: string; compact?: boolean }) {
  const { overrides } = useList();
  const reviewed = overrides[entryId]?.reviewed ?? status !== "para_revisar";
  if (reviewed) return null;
  if (compact)
    return (
      <>
        <ReviewDot place="row" className="ml-1.5" title="Para revisar: abra o lançamento para ver o motivo" />
        <span className="sr-only">Para revisar</span>
      </>
    );
  return (
    <Badge variant="caution" className="ml-1.5 align-middle" title="Para revisar: abra o lançamento para ver o motivo">
      Revisar
    </Badge>
  );
}

export function FolderStatus({ entryId, filed, split }: { entryId: string; filed: boolean; split?: SplitRow }) {
  const { canEdit, toggleFiled, busyEntryId } = useList();
  const label = filed ? "Arquivado" : "Pendente";
  const variant = filed ? "success" : "caution";
  const icon = filed ? (
    <IconFolderCheck className="size-3.5" aria-hidden />
  ) : (
    <IconFolderExclamation className="size-3.5" aria-hidden />
  );
  const action = filed ? "Marcar documento como pendente" : "Marcar documento como arquivado";
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {canEdit && split && !split.revenue_invoice_id ? (
        <Badge
          size="md"
          variant={variant}
          className="cursor-pointer hover:ring-1 hover:ring-current disabled:opacity-50 [&>svg]:size-3.5!"
          render={
            <button
              type="button"
              disabled={busyEntryId === entryId}
              onClick={() => toggleFiled(entryId, !filed, split.split_id)}
              title={action}
              aria-label={`${label}. ${action}`}
            />
          }
        >
          {icon}
          {label}
        </Badge>
      ) : (
        <Badge size="md" variant={variant} className="[&>svg]:size-3.5!">
          {icon}
          {label}
        </Badge>
      )}
    </span>
  );
}

/**
 * Menu ⋯ da linha/cartão. Até o primeiro clique é só o botão: o menu (Base UI) é montado aberto nessa hora, para as
 * linhas e cartões montados durante a rolagem (listas virtualizadas) saírem baratos.
 */
export function EntryRowActions({ entryId, filed, split }: { entryId: string; filed: boolean; split?: SplitRow }) {
  const [active, setActive] = useState(false);
  if (!active)
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Ações do lançamento"
        aria-haspopup="menu"
        aria-expanded={false}
        onClick={() => setActive(true)}
      >
        <IconDots />
      </Button>
    );
  return <EntryRowMenu entryId={entryId} filed={filed} split={split} />;
}

/** Ações de um lançamento na lista: as mesmas no ⋯ e no clique direito da linha (tabelas de Movimentações e
 * Detalhamento). */
export function useEntryActionGroups() {
  const { canEdit, canIssue, detailHref, requestDelete, requestReceipt, toggleFiled } = useList();
  const router = useRouter();
  return (entryId: string, filed: boolean, split?: SplitRow): RowActionGroups => {
    const options = split?.receiptActions;
    const defaults =
      canIssue && split && options?.signatureReady
        ? receiptDefaults({ date: split.entry_date, totalCents: options.remainingCents }, split.payment_method_name, [])
        : null;
    return [
      [
        {
          label: (
            <>
              <IconFileDescription /> {canEdit ? "Detalhes e edição" : "Detalhes"}
            </>
          ),
          onSelect: () => router.push(detailHref(entryId)),
        },
        canEdit &&
          split &&
          !split.revenue_invoice_id && {
            label: (
              <>
                {filed ? <IconFolderExclamation /> : <IconFolderCheck />}{" "}
                {filed ? "Marcar documento como pendente" : "Marcar documento como arquivado"}
              </>
            ),
            onSelect: () => toggleFiled(entryId, !filed, split.split_id),
          },
      ],
      [
        options?.hasReceipts && { label: "Ver recibos", href: `${detailHref(entryId)}#recibos` },
        defaults &&
          split && {
            label: "Emitir recibo…",
            onSelect: () => requestReceipt({ entryId, entryName: split.entry_name, defaults }),
          },
      ],
      [
        canEdit && {
          label: (
            <>
              <IconTrash /> Excluir
            </>
          ),
          destructive: true,
          onSelect: () => requestDelete(entryId),
        },
      ],
    ];
  };
}

function EntryRowMenu({ entryId, filed, split }: { entryId: string; filed: boolean; split?: SplitRow }) {
  const groups = useEntryActionGroups()(entryId, filed, split);
  return <RowActionsButton groups={groups} label="Ações do lançamento" defaultOpen />;
}

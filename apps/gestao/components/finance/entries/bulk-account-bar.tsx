"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { ATTACHMENTS_ENABLED } from "@/lib/features";
import { toast } from "sonner";
import {
  IconArrowsExchange,
  IconArrowsJoin,
  IconArrowsSplit,
  IconCategory,
  IconChecks,
  IconChevronDown,
  IconCreditCard,
  IconFlag,
  IconFolderCheck,
  IconFolderExclamation,
  IconTrash,
  IconUser,
  IconX,
} from "@tabler/icons-react";
import {
  type MergeData,
  deleteEntries,
  mergeSplitEntries,
  moveEntriesAccount,
  reviewEntries,
  setEntriesPaymentMethod,
  setSplitsAssociate,
  setSplitsDocument,
  setSplitsFiled,
  setSplitsCategory,
  splitSplitEntries,
} from "@/app/actions";
import { FlagReviewDialog } from "@/components/finance/entries/review-entry";
import { Button } from "@geas/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@geas/ui/components/dropdown-menu";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Textarea } from "@geas/ui/components/textarea";
import { OptionCombobox, OptionSelect, type Option } from "@geas/ui/components/option-controls";
import type { CategoryItem } from "@/lib/finance/categories";
import { CategoryPicker } from "./category-picker";
import { EntryNameLabel } from "./entry-name-label";
import { useEntrySelection, type SelectedEntry } from "./entry-editor";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
type Dialogs =
  "conta" | "forma" | "rubrica" | "associado" | "agrupar" | "desagrupar" | "sinalizar" | "excluir" | "documento" | null;

/** Barra em lote, acima da lista: contagem, ações e limpar. */
function Bar({
  count,
  children,
  onClear,
  pending,
}: {
  count: string;
  children: ReactNode;
  onClear: () => void;
  pending: boolean;
}) {
  return (
    <section
      aria-label="Ações em lote"
      className="flex flex-wrap items-center gap-2 rounded-lg border border-primary bg-accent/40 px-3 py-2"
    >
      <div className="flex shrink-0 items-center gap-1">
        <Button
          size="icon-lg"
          variant="ghost"
          onClick={onClear}
          disabled={pending}
          aria-label="Limpar seleção"
          title="Limpar seleção"
        >
          <IconX />
        </Button>
        <p className="m-0 text-sm font-semibold whitespace-nowrap" aria-live="polite">
          {count}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </section>
  );
}

/** Diálogo de uma ação em lote: um campo, confirmar ou cancelar. */
function BulkDialog({
  open,
  onClose,
  title,
  description,
  confirm,
  pendingLabel = "Salvando…",
  destructive,
  disabled,
  pending,
  onConfirm,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: ReactNode;
  confirm: string;
  pendingLabel?: string;
  destructive?: boolean;
  disabled: boolean;
  pending: boolean;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
    >
      <DialogContent className="w-[min(32rem,calc(100%-2rem))]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {/* formulário: Enter num campo e Ctrl+Enter confirmam */}
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!disabled && !pending) onConfirm();
          }}
        >
          {children && <div className="grid gap-1.5">{children}</div>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant={destructive ? "destructive-solid" : "default"}
              disabled={disabled || pending}
            >
              {pending ? pendingLabel : confirm}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Movimentações: com lançamentos marcados, mover de conta (conciliados em outra conta perdem o vínculo), trocar a
 * forma de pagamento, marcar revisados os do registro rápido e sinalizar
 * para revisar com um motivo (065).
 */
export function BulkAccountBar({ accounts, paymentMethods }: { accounts: Option[]; paymentMethods: Option[] }) {
  const { canBulk, selected, clearSelection, override } = useEntrySelection();
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [accountId, setAccountId] = useState("");
  const [methodId, setMethodId] = useState("");
  const [pending, startTransition] = useTransition();
  // sinalizar: a seleção sai só quando o diálogo fecha (antes, a barra sumiria com ele e o aviso de sucesso)
  const flagged = useRef(false);
  if (!canBulk || selected.size === 0) return null;

  const entries = [...selected.entries()];
  const ids = entries.map(([id]) => id);
  const reconciledCount = entries.filter(([, entry]) => entry.reconciled).length;
  const target = accounts.find((account) => account.value === accountId);
  const moving = target ? entries.filter(([, entry]) => entry.accountName !== target.label) : [];
  const unlinking = moving.filter(([, entry]) => entry.reconciled).length;
  const method = paymentMethods.find((option) => option.value === methodId);
  const done = () => {
    setDialog(null);
    clearSelection();
    setAccountId("");
    setMethodId("");
  };

  function move() {
    if (!target) return;
    startTransition(async () => {
      const result = await moveEntriesAccount(ids, target.value);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      for (const [id, entry] of moving)
        override(id, { accountName: target.label, ...(entry.reconciled && { reconciled: false }) });
      const parts = [`${plural(result.moved ?? 0, "lançamento movido", "lançamentos movidos")} para ${target.label}`];
      if (result.unchanged) parts.push(`${plural(result.unchanged, "já estava", "já estavam")} nela`);
      if (result.unlinked) parts.push(`${plural(result.unlinked, "conciliação desfeita", "conciliações desfeitas")}`);
      toast.success(`${parts.join("; ")}.`);
      done();
    });
  }

  function changeMethod() {
    if (!method) return;
    startTransition(async () => {
      const result = await setEntriesPaymentMethod(ids, method.value);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      for (const id of ids) override(id, { paymentMethodName: method.label });
      toast.success(
        result.changed
          ? `Forma de pagamento de ${plural(result.changed, "lançamento", "lançamentos")} trocada para ${method.label}.`
          : `Os selecionados já eram ${method.label}.`,
      );
      done();
    });
  }

  function review() {
    startTransition(async () => {
      const result = await reviewEntries(ids);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      for (const id of ids) override(id, { reviewed: true });
      toast.success(
        result.reviewed
          ? `${plural(result.reviewed, "lançamento marcado", "lançamentos marcados")} como revisado.`
          : "Nenhum dos selecionados estava para revisar.",
      );
      done();
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteEntries(ids);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      const deletedIds = result.deletedIds ?? [];
      const failed = result.failed ?? [];
      for (const id of deletedIds) override(id, { deleted: true });
      for (const item of failed) override(item.id, { reviewed: false });
      if (failed.length > 0 && deletedIds.length > 0) {
        toast.error(
          `${plural(deletedIds.length, "lançamento excluído", "lançamentos excluídos")}. ${plural(failed.length, "não pôde ser excluído e ficou", "não puderam ser excluídos e ficaram")} para revisar (veja a observação).`,
        );
      } else if (failed.length > 0) {
        toast.error(
          `${plural(failed.length, "lançamento não pôde ser excluído e ficou", "lançamentos não puderam ser excluídos e ficaram")} para revisar (veja a observação).`,
        );
      } else {
        toast.info(`${plural(deletedIds.length, "lançamento excluído", "lançamentos excluídos")}.`);
      }
      done();
    });
  }

  return (
    <Bar
      count={plural(selected.size, "lançamento selecionado", "lançamentos selecionados")}
      onClear={clearSelection}
      pending={pending}
    >
      <Button variant="outline" onClick={() => setDialog("conta")} disabled={pending}>
        <IconArrowsExchange data-icon="inline-start" /> Mover de conta
      </Button>
      <Button variant="outline" onClick={() => setDialog("forma")} disabled={pending}>
        <IconCreditCard data-icon="inline-start" /> Forma de pagamento
      </Button>
      <Button variant="outline" onClick={review} disabled={pending}>
        <IconChecks data-icon="inline-start" /> Marcar revisados
      </Button>
      <Button variant="outline" onClick={() => setDialog("sinalizar")} disabled={pending}>
        <IconFlag data-icon="inline-start" /> Sinalizar para revisar…
      </Button>
      <Button variant="destructive" onClick={() => setDialog("excluir")} disabled={pending}>
        <IconTrash data-icon="inline-start" /> Excluir…
      </Button>
      <FlagReviewDialog
        entryIds={ids}
        open={dialog === "sinalizar"}
        onOpenChange={(open) => {
          setDialog(open ? "sinalizar" : null);
          if (!open && flagged.current) {
            flagged.current = false;
            clearSelection();
          }
        }}
        onFlagged={() => {
          for (const id of ids) override(id, { reviewed: false });
          flagged.current = true;
        }}
      />

      <BulkDialog
        open={dialog === "conta"}
        onClose={() => setDialog(null)}
        title={`Mover ${plural(selected.size, "lançamento", "lançamentos")} de conta`}
        pending={pending}
        confirm={unlinking ? `Mover e desfazer ${plural(unlinking, "conciliação", "conciliações")}` : "Mover"}
        disabled={!target}
        onConfirm={move}
        description={
          unlinking ? (
            <>
              {plural(
                unlinking,
                "lançamento selecionado está conciliado",
                "lançamentos selecionados estão conciliados",
              )}{" "}
              com o extrato de outra conta: ao mudar a conta, o vínculo é desfeito e as linhas do extrato voltam a ficar
              abertas na conciliação.
            </>
          ) : (
            "Os lançamentos passam para a conta escolhida; a mudança fica no histórico de cada um."
          )
        }
      >
        <Label htmlFor="bulk-account">Conta</Label>
        <OptionSelect
          id="bulk-account"
          value={accountId}
          onValueChange={setAccountId}
          options={accounts}
          placeholder="Escolha a conta…"
        />
      </BulkDialog>
      <BulkDialog
        open={dialog === "forma"}
        onClose={() => setDialog(null)}
        title={`Forma de pagamento de ${plural(selected.size, "lançamento", "lançamentos")}`}
        pending={pending}
        confirm="Trocar"
        disabled={!method}
        onConfirm={changeMethod}
        description="Muda só a forma de pagamento: a conta e a conciliação continuam como estão."
      >
        <Label htmlFor="bulk-method">Forma de pagamento</Label>
        <OptionSelect
          id="bulk-method"
          value={methodId}
          onValueChange={setMethodId}
          options={paymentMethods}
          placeholder="Escolha a forma…"
        />
      </BulkDialog>
      <BulkDialog
        open={dialog === "excluir"}
        onClose={() => setDialog(null)}
        title={`Excluir ${plural(selected.size, "lançamento", "lançamentos")}?`}
        pending={pending}
        pendingLabel="Excluindo…"
        confirm={`Excluir ${plural(selected.size, "lançamento", "lançamentos")}`}
        destructive
        disabled={false}
        onConfirm={remove}
        description={
          <>
            Os lançamentos selecionados, todos os seus rateios e os anexos serão excluídos (junto com as linhas de
            dívida que geraram sem pagamentos). Os que não puderem ser excluídos ficam para revisar com o motivo na
            observação. A exclusão fica registrada na auditoria.
          </>
        }
      >
        {reconciledCount > 0 ? (
          <p className="m-0 rounded-md border border-caution/40 bg-caution-soft px-3 py-2 text-xs text-foreground">
            {plural(
              reconciledCount,
              "lançamento selecionado está conciliado",
              "lançamentos selecionados estão conciliados",
            )}{" "}
            com o extrato: ao excluir, a conciliação será desfeita e as linhas do extrato voltarão a ficar abertas.
          </p>
        ) : null}
      </BulkDialog>
    </Bar>
  );
}

/**
 * Detalhamento: com rateios marcados, trocar a rubrica (o valor continua; a rubrica tem de servir ao tipo, entrada ou
 * saída) ou o associado. Rateios de mensalidade só vão para rubrica de mensalidade e não trocam de associado aqui.
 */
export function BulkSplitBar({
  categories,
  associates,
  accounts,
  paymentMethods,
}: {
  categories: CategoryItem[];
  associates: Option[];
  accounts: Option[];
  paymentMethods: Option[];
}) {
  const { canBulk, canSelectSplits, selected, clearSelection, override, reloadList } = useEntrySelection();
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [categoryId, setCategoryId] = useState("");
  const [associateId, setAssociateId] = useState("");
  const [document, setDocument] = useState("");
  const [fileDocument, setFileDocument] = useState(false);
  const [pending, startTransition] = useTransition();
  if (!canSelectSplits || selected.size === 0) return null;

  const ids = [...selected.keys()];
  const entryCount = new Set([...selected.values()].map((entry) => entry.entryId)).size;
  const amounts = [...selected.values()].map((entry) => entry.amountCents ?? 0);
  const kind = amounts.every((cents) => cents > 0) ? "receita" : amounts.every((cents) => cents < 0) ? "despesa" : null;
  const category = categories.find((item) => item.id === categoryId);
  const done = () => {
    setDialog(null);
    clearSelection();
    setCategoryId("");
    setAssociateId("");
  };
  const count = plural(selected.size, "rateio", "rateios");

  function saveDocument() {
    startTransition(async () => {
      const result = await setSplitsDocument(ids, document, fileDocument);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      reloadList();
      toast.success(
        result.changed
          ? `${plural(result.changed, "rateio atualizado", "rateios atualizados")}.`
          : "Os rateios já estão com esse documento.",
      );
      done();
    });
  }

  function file(filed: boolean) {
    startTransition(async () => {
      const result = await setSplitsFiled(ids, filed);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      reloadList();
      toast.success(
        result.changed
          ? `${plural(result.changed, "Rateio atualizado", "Rateios atualizados")}.`
          : "Os selecionados já estão nessa situação ou têm nota fiscal vinculada.",
      );
      done();
    });
  }

  function changeCategory() {
    if (!category) return;
    startTransition(async () => {
      const result = await setSplitsCategory(ids, category.id);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      if (result.changed) reloadList();
      toast.success(
        result.changed
          ? `Rubrica trocada em ${plural(result.changed, "lançamento", "lançamentos")}.`
          : "Os rateios já estavam nesta rubrica.",
      );
      done();
    });
  }

  function changeAssociate() {
    startTransition(async () => {
      const result = await setSplitsAssociate(ids, associateId);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      const name = associates.find((option) => option.value === associateId)?.label ?? null;
      for (const id of ids) override(id, { associateName: name });
      toast.success(
        result.changed
          ? `${name ? `Associado ${name}` : "Associado retirado"} em ${plural(result.changed, "lançamento", "lançamentos")}.`
          : "Nada mudou: os rateios já estavam assim.",
      );
      done();
    });
  }

  function merge(data: MergeData) {
    startTransition(async () => {
      const result = await mergeSplitEntries(ids, data);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(`${plural(entryCount, "lançamento agrupado", "lançamentos agrupados")} em um só.`);
      setDialog(null);
      clearSelection();
      reloadList();
    });
  }

  function split() {
    startTransition(async () => {
      const result = await splitSplitEntries(ids);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(`${plural(result.changed ?? 0, "lançamento novo", "lançamentos novos")}, um por rateio.`);
      setDialog(null);
      clearSelection();
      reloadList();
    });
  }

  return (
    <Bar
      count={plural(selected.size, "rateio selecionado", "rateios selecionados")}
      onClear={clearSelection}
      pending={pending}
    >
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" disabled={pending} />}>
          <IconFolderCheck data-icon="inline-start" /> Documentos <IconChevronDown data-icon="inline-end" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem
            onClick={() => {
              setDocument("");
              setFileDocument(false);
              setDialog("documento");
            }}
          >
            Informar número do documento…
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => file(true)}>
            <IconFolderCheck /> Marcar como documentados
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => file(false)}>
            <IconFolderExclamation /> Marcar como pendentes
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <BulkDialog
        open={dialog === "documento"}
        onClose={() => setDialog(null)}
        title={`Documento de ${count}`}
        description="Aplique o mesmo número aos rateios selecionados. O novo número substitui o documento desses rateios."
        pending={pending}
        confirm="Salvar documento"
        disabled={!document.trim()}
        onConfirm={saveDocument}
      >
        <Label htmlFor="bulk-split-document">Número do documento</Label>
        <Input
          id="bulk-split-document"
          value={document}
          onChange={(event) => setDocument(event.target.value)}
          maxLength={60}
          placeholder="NF 1234"
        />
        <Label className="mt-2 w-fit cursor-pointer gap-2">
          <Checkbox checked={fileDocument} onCheckedChange={(checked) => setFileDocument(checked === true)} />
          Marcar como arquivados
        </Label>
      </BulkDialog>
      {canBulk && (
        <>
          <Button variant="outline" onClick={() => setDialog("rubrica")} disabled={pending}>
            <IconCategory data-icon="inline-start" /> Trocar rubrica
          </Button>
          <Button variant="outline" onClick={() => setDialog("associado")} disabled={pending}>
            <IconUser data-icon="inline-start" /> Associado
          </Button>
          <Button
            variant="outline"
            onClick={() => setDialog("agrupar")}
            disabled={pending || entryCount < 2}
            title={entryCount < 2 ? "Marque rateios de pelo menos dois lançamentos" : undefined}
          >
            <IconArrowsJoin data-icon="inline-start" /> Agrupar
          </Button>
          <Button variant="outline" onClick={() => setDialog("desagrupar")} disabled={pending}>
            <IconArrowsSplit data-icon="inline-start" /> Desagrupar
          </Button>
        </>
      )}

      {dialog === "agrupar" && (
        <MergeDialog
          onClose={() => setDialog(null)}
          pending={pending}
          onConfirm={merge}
          splits={[...selected.values()]}
          accounts={accounts}
          paymentMethods={paymentMethods}
        />
      )}
      <BulkDialog
        open={dialog === "desagrupar"}
        onClose={() => setDialog(null)}
        title={`Desagrupar ${count}`}
        pending={pending}
        confirm="Desagrupar"
        disabled={false}
        onConfirm={split}
        description={
          <>
            Cada rateio marcado vira um lançamento próprio, com a data, o nome, a conta e a forma do lançamento de
            origem. O documento permanece no rateio.
            {ATTACHMENTS_ENABLED && " O anexo do rateio vai com ele; o comum a todos os rateios fica no original."} Se
            todos os rateios de um lançamento forem marcados, o primeiro fica no original. Lançamento conciliado não
            muda.
          </>
        }
      >
        <p className="m-0 text-sm text-muted-foreground">Para juntar de novo, marque os rateios e use Agrupar.</p>
      </BulkDialog>

      <BulkDialog
        open={dialog === "rubrica"}
        onClose={() => setDialog(null)}
        title={`Rubrica de ${count}`}
        pending={pending}
        confirm="Trocar rubrica"
        disabled={!category}
        onConfirm={changeCategory}
        description={
          kind
            ? `Só rateios de ${kind === "receita" ? "entrada" : "saída"} selecionados: escolha uma rubrica de ${kind}. O valor de cada rateio continua o mesmo.`
            : "Há rateios de entrada e de saída na seleção: uma rubrica de receita ou de despesa não serve aos dois. Selecione só um tipo."
        }
      >
        <Label htmlFor="bulk-category">Rubrica</Label>
        <CategoryPicker
          id="bulk-category"
          value={categoryId}
          onChange={setCategoryId}
          categories={categories}
          preferredKind={kind}
          usedIds={[]}
          disabled={!kind}
          placeholder="Buscar rubrica…"
        />
      </BulkDialog>
      <BulkDialog
        open={dialog === "associado"}
        onClose={() => setDialog(null)}
        title={`Associado de ${count}`}
        pending={pending}
        confirm={associateId ? "Definir associado" : "Tirar o associado"}
        disabled={false}
        onConfirm={changeAssociate}
        description="Deixe vazio para tirar o associado dos rateios. Rateios de mensalidade e lançamentos que pagam dívida não mudam aqui (use Mensalidades ou o próprio lançamento)."
      >
        <Label htmlFor="bulk-associate">Associado</Label>
        <OptionCombobox
          id="bulk-associate"
          value={associateId}
          onValueChange={setAssociateId}
          options={associates}
          placeholder="Buscar associado… (vazio = nenhum)"
          emptyText="Nenhum associado encontrado."
        />
      </BulkDialog>
    </Bar>
  );
}

type EntryChoice = {
  id: string;
  date: string;
  name: string;
  account: string;
  method: string;
};

/**
 * Agrupar: os dados do lançamento que resulta são preenchidos aqui (nada é escolhido sozinho). O formulário começa com
 * os dados do lançamento do primeiro rateio marcado; "Copiar dados de" troca para os de outro lançamento envolvido.
 */
function MergeDialog({
  splits,
  accounts,
  paymentMethods,
  pending,
  onClose,
  onConfirm,
}: {
  splits: SelectedEntry[];
  accounts: Option[];
  paymentMethods: Option[];
  pending: boolean;
  onClose: () => void;
  onConfirm: (data: MergeData) => void;
}) {
  const choices: EntryChoice[] = [];
  for (const split of splits) {
    if (!split.entryId || choices.some((choice) => choice.id === split.entryId)) continue;
    choices.push({
      id: split.entryId,
      date: split.entryDate ?? "",
      name: split.entryName ?? "",
      account: split.accountName ?? "",
      method: split.paymentMethodName ?? "",
    });
  }
  const idOf = (options: Option[], label: string) => options.find((option) => option.label === label)?.value ?? "";
  const fromChoice = (choice: EntryChoice | undefined): MergeData => ({
    date: choice?.date ?? "",
    name: choice?.name ?? "",
    accountId: idOf(accounts, choice?.account ?? ""),
    paymentMethodId: idOf(paymentMethods, choice?.method ?? ""),
    notes: "",
  });
  const [source, setSource] = useState(choices[0]?.id ?? "");
  const [data, setData] = useState<MergeData>(() => fromChoice(choices[0]));
  const set = (patch: Partial<MergeData>) => setData((current) => ({ ...current, ...patch }));
  const total = splits.reduce((sum, split) => sum + (split.amountCents ?? 0), 0);
  const ready = data.date && data.name.trim().length >= 2 && data.accountId && data.paymentMethodId;
  const label = (choice: EntryChoice) =>
    `${choice.date.split("-").reverse().join("/")} · ${choice.name} · ${choice.account}`;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="w-[min(40rem,calc(100%-2rem))]">
        <DialogHeader>
          <DialogTitle>Agrupar {plural(choices.length, "lançamento", "lançamentos")} em um só</DialogTitle>
          <DialogDescription>
            Os rateios destes lançamentos passam a ser de um lançamento só (
            {plural(splits.length, "rateio marcado", "rateios marcados")}; os demais rateios dos mesmos lançamentos vão
            junto). Preencha os dados do lançamento que resulta. Lançamentos conciliados não agrupam.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (ready && !pending) onConfirm(data);
          }}
        >
          <div className="grid items-start gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="merge-source">Copiar dados de</Label>
              <OptionSelect
                id="merge-source"
                value={source}
                onValueChange={(id) => {
                  setSource(id);
                  setData((current) => ({ ...fromChoice(choices.find((c) => c.id === id)), notes: current.notes }));
                }}
                options={choices.map((choice) => ({ value: choice.id, label: label(choice) }))}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="merge-date">Data</Label>
              <Input
                id="merge-date"
                type="date"
                value={data.date}
                onChange={(e) => set({ date: e.target.value })}
                className="num"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="merge-total">Total (soma dos rateios)</Label>
              <Input
                id="merge-total"
                value={(total / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                readOnly
                className="num"
              />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <EntryNameLabel htmlFor="merge-name" />
              <Input
                id="merge-name"
                value={data.name}
                maxLength={200}
                onChange={(e) => set({ name: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="merge-account">Conta</Label>
              <OptionSelect
                id="merge-account"
                value={data.accountId}
                onValueChange={(accountId) => set({ accountId })}
                options={accounts}
                placeholder="Escolha a conta…"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="merge-method">Forma de pagamento</Label>
              <OptionSelect
                id="merge-method"
                value={data.paymentMethodId}
                onValueChange={(paymentMethodId) => set({ paymentMethodId })}
                options={paymentMethods}
                placeholder="Escolha a forma…"
              />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="merge-notes">Observações</Label>
              <Textarea
                id="merge-notes"
                value={data.notes}
                maxLength={2000}
                rows={2}
                onChange={(e) => set({ notes: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!ready || pending}>
              {pending ? "Agrupando…" : "Agrupar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

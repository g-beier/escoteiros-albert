"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  IconArrowMerge,
  IconArrowsTransferUp,
  IconCategory,
  IconCircleHalf2,
  IconPackageExport,
  IconShoppingBag,
  IconToolsKitchen2,
  IconX,
} from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import type { Option } from "@geas/ui/components/option-controls";
import { bulkEdit, bulkMergeMaterials } from "@/app/(inventario)/inventario/materiais/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import type { BulkAction } from "@/lib/inventory/model";
import { conditionOptions, writeOffOptions } from "@/lib/inventory/vocabulary";
import type { StockPermissions } from "@/lib/inventory/access";
import { NotesField, SelectField } from "./fields";

/**
 * Seleção em massa da lista de Materiais, com um só ouvinte (delegado), como o StockEditor: as caixas são
 * `input[data-sel]` renderizadas no servidor, dentro do `<tr data-m data-location>` que dá o alvo `"material|divisão"`; a do cabeçalho é `input[data-sel-all]`.
 * Shift + clique marca o intervalo desde a última caixa clicada. Com algo marcado, aparece a barra de ações no rodapé.
 * A página monta este componente com `key` = endereço da lista: trocar filtro ou aba começa uma seleção nova.
 */
export function BulkSelection({
  locations,
  families,
  can,
  children,
}: {
  locations: Option[];
  families: Option[];
  /** Cada ação da barra aparece só para quem tem a permissão dela. */
  can: StockPermissions;
  children: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const last = useRef<number | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [dialog, setDialog] = useState<BulkAction | "unificar" | null>(null);
  // Materiais distintos das linhas marcadas (nome e controle lidos da linha), para escolher qual fica ao unificar.
  const [merging, setMerging] = useState<MergePick[]>([]);
  const [keepId, setKeepId] = useState("");

  // "material|divisão", dos atributos do `<tr>` da linha (a caixa não repete os ids)
  const targetOf = (box: HTMLInputElement) => {
    const row = box.closest<HTMLElement>("tr[data-m]");
    return `${row?.dataset.m ?? ""}|${row?.dataset.location ?? ""}`;
  };
  const boxes = () => [...(frame.current?.querySelectorAll<HTMLInputElement>("input[data-sel]") ?? [])];
  const sync = () => {
    const all = boxes();
    const checked = all.filter((box) => box.checked).map(targetOf);
    setSelected(checked);
    const head = frame.current?.querySelector<HTMLInputElement>("input[data-sel-all]");
    if (head) {
      head.checked = all.length > 0 && checked.length === all.length;
      head.indeterminate = checked.length > 0 && checked.length < all.length;
    }
  };

  function onClick(event: React.MouseEvent<HTMLDivElement>) {
    const box = (event.target as HTMLElement).closest<HTMLInputElement>("input[data-sel], input[data-sel-all]");
    if (!box) return;
    const all = boxes();
    if (box.hasAttribute("data-sel-all")) {
      for (const row of all) row.checked = box.checked;
      last.current = null;
    } else {
      const index = all.indexOf(box);
      if (event.shiftKey && last.current !== null && last.current !== index) {
        const [from, to] = last.current < index ? [last.current, index] : [index, last.current];
        for (const row of all.slice(from, to + 1)) row.checked = box.checked;
      }
      last.current = index;
    }
    sync();
  }

  function openMerge() {
    const seen = new Map<string, MergePick>();
    for (const box of boxes()) {
      const row = box.closest<HTMLElement>("tr[data-m]");
      const id = row?.dataset.m;
      if (!box.checked || !row || !id || seen.has(id)) continue;
      const name = row.querySelector("a[data-material-sheet]")?.textContent?.trim() ?? "";
      seen.set(id, { id, name, lot: row.hasAttribute("data-lot") });
    }
    const list = [...seen.values()];
    setMerging(list);
    setKeepId(list[0]?.id ?? "");
    setDialog("unificar");
  }

  function clear() {
    for (const box of boxes()) box.checked = false;
    last.current = null;
    sync();
  }

  const withStock = selected.filter((key) => !key.endsWith("|")).length;
  const materials = new Set(selected.map((key) => key.split("|")[0])).size;
  const count = `${selected.length} ${selected.length === 1 ? "linha" : "linhas"}`;
  const stockNote = withStock < selected.length ? ` As ${selected.length - withStock} sem estoque ficam de fora.` : "";
  const wholeMaterial = `Vale para o material inteiro, em todas as divisões (${materials} ${materials === 1 ? "material" : "materiais"}).`;
  const common = {
    open: true,
    onOpenChange: (open: boolean) => {
      if (!open) setDialog(null);
    },
    action: async (...args: Parameters<typeof bulkEdit>) => {
      const result = await bulkEdit(...args);
      if (!result.error) clear();
      return result;
    },
  };
  const hidden = (action: BulkAction) => ({ action, targets: JSON.stringify(selected) });

  return (
    <>
      <div ref={frame} onClick={onClick} className="contents">
        {children}
      </div>
      {/* Uma linha só, da largura do conteúdo (centrada); contagem e "limpar" nunca quebram. Abaixo de `md` as ações
          descem para uma segunda linha e quebram entre si. Rótulos curtos com "…": cada um abre um diálogo. */}
      {selected.length > 0 && (
        <div
          role="region"
          aria-label="Ações com os materiais selecionados"
          className="fixed inset-x-3 bottom-3 z-40 mx-auto flex w-fit max-w-full flex-wrap items-center gap-x-4 gap-y-2 surface py-2 pr-2 pl-1 shadow-lg md:flex-nowrap"
        >
          <div className="flex shrink-0 items-center gap-1">
            <Button size="icon-lg" variant="ghost" onClick={clear} aria-label="Limpar seleção" title="Limpar seleção">
              <IconX />
            </Button>
            <span className="text-sm font-semibold whitespace-nowrap tabular-nums" aria-live="polite">
              {selected.length} selecionada{selected.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 md:flex-nowrap">
            {can.move && (
              <Button
                variant="outline"
                className="pointer-coarse:h-11"
                disabled={!withStock}
                onClick={() => setDialog("transferir")}
              >
                <IconArrowsTransferUp data-icon="inline-start" /> Transferir…
              </Button>
            )}
            {can.edit && (
              <Button variant="outline" className="pointer-coarse:h-11" onClick={() => setDialog("familia")}>
                <IconCategory data-icon="inline-start" /> Família…
              </Button>
            )}
            {can.move && (
              <Button
                variant="outline"
                className="pointer-coarse:h-11"
                disabled={!withStock}
                onClick={() => setDialog("condicao")}
              >
                <IconCircleHalf2 data-icon="inline-start" /> Condição…
              </Button>
            )}
            {can.edit && (
              <Button variant="outline" className="pointer-coarse:h-11" onClick={() => setDialog("consumivel")}>
                <IconToolsKitchen2 data-icon="inline-start" /> Consumível…
              </Button>
            )}
            {can.sell && (
              <Button
                variant="outline"
                className="pointer-coarse:h-11"
                disabled={!withStock}
                onClick={() => setDialog("venda")}
              >
                <IconShoppingBag data-icon="inline-start" /> Lojinha…
              </Button>
            )}
            {can.configure && can.edit && (
              <Button
                variant="outline"
                className="pointer-coarse:h-11"
                disabled={materials < 2}
                title={materials < 2 ? "Marque linhas de pelo menos dois materiais" : undefined}
                onClick={openMerge}
              >
                <IconArrowMerge data-icon="inline-start" /> Unificar…
              </Button>
            )}
            {can.move && (
              <Button
                variant="outline"
                className="pointer-coarse:h-11"
                disabled={!withStock}
                onClick={() => setDialog("baixa")}
              >
                <IconPackageExport data-icon="inline-start" /> Dar baixa…
              </Button>
            )}
          </div>
        </div>
      )}

      {dialog === "unificar" && (
        <MergeDialog
          picks={merging}
          keepId={keepId}
          onKeep={setKeepId}
          onOpenChange={common.onOpenChange}
          action={async (...args: Parameters<typeof bulkMergeMaterials>) => {
            const result = await bulkMergeMaterials(...args);
            if (!result.error) clear();
            return result;
          }}
        />
      )}

      {dialog === "transferir" && (
        <ActionDialog
          {...common}
          title={`Transferir ${count}`}
          submitLabel="Transferir"
          hidden={hidden("transferir")}
          description={`Tudo o que cada material tem na divisão da linha (lotes e peças) vai para a divisão escolhida; lotes iguais se juntam.${stockNote}`}
        >
          <SelectField
            id="bulk-location"
            name="locationId"
            label="Nova divisão"
            options={locations}
            className="sm:col-span-2"
          />
          <NotesField id="bulk-transfer-notes" />
        </ActionDialog>
      )}
      {dialog === "condicao" && (
        <ActionDialog
          {...common}
          title={`Condição de ${count}`}
          submitLabel="Registrar condição"
          hidden={hidden("condicao")}
          description={`Todos os lotes e peças de cada linha passam para a condição escolhida.${stockNote}`}
        >
          <SelectField
            id="bulk-condition"
            name="condition"
            label="Condição"
            options={conditionOptions}
            className="sm:col-span-2"
          />
          <NotesField id="bulk-condition-notes" />
        </ActionDialog>
      )}
      {dialog === "baixa" && (
        <ActionDialog
          {...common}
          destructive
          title={`Dar baixa em ${count}`}
          submitLabel="Dar baixa em tudo"
          hidden={hidden("baixa")}
          description={`Baixa de toda a quantidade de cada linha (lotes e peças daquela divisão). Para baixar só parte, abra a ficha do material.${stockNote}`}
        >
          <SelectField
            id="bulk-reason"
            name="reason"
            label="Motivo"
            options={writeOffOptions}
            className="sm:col-span-2"
          />
          <NotesField id="bulk-writeoff-notes" />
        </ActionDialog>
      )}
      {dialog === "familia" && (
        <ActionDialog
          {...common}
          title={`Família de ${count}`}
          submitLabel="Alterar família"
          hidden={hidden("familia")}
          description={wholeMaterial}
        >
          <SelectField
            id="bulk-family"
            name="familyId"
            label="Família"
            options={families}
            emptyLabel="Sem família"
            className="sm:col-span-2"
          />
        </ActionDialog>
      )}
      {dialog === "consumivel" && (
        <ActionDialog
          {...common}
          title={`Consumível: ${count}`}
          submitLabel="Salvar"
          hidden={hidden("consumivel")}
          description={`${wholeMaterial} Consumível é só para material por quantidade.`}
        >
          <SelectField
            id="bulk-consumable"
            name="consumable"
            label="Consumível"
            defaultValue="sim"
            className="sm:col-span-2"
            options={[
              { value: "sim", label: "Sim: some com o uso (consumir)" },
              { value: "nao", label: "Não: patrimônio (dar baixa)" },
            ]}
          />
        </ActionDialog>
      )}
      {dialog === "venda" && (
        <ActionDialog
          {...common}
          title={`Lojinha: ${count}`}
          submitLabel="Salvar"
          hidden={hidden("venda")}
          description={`Todos os lotes de cada linha (o material naquela divisão). Peças ficam de fora. Cada lote mantém o preço que tem; para dar preço ou separar só parte de um lote, use o menu do lote no material.${stockNote}`}
        >
          <SelectField
            id="bulk-sale"
            name="forSale"
            label="À venda na Lojinha"
            defaultValue="sim"
            className="sm:col-span-2"
            options={[
              { value: "sim", label: "Sim: aparece nos itens vendidos do Financeiro" },
              { value: "nao", label: "Não: tira da Lojinha" },
            ]}
          />
        </ActionDialog>
      )}
    </>
  );
}

type MergePick = { id: string; name: string; lot: boolean };

/**
 * Unificar os materiais marcados: escolhe o que fica; os outros passam para ele com lotes e peças como estão (lotes não
 * se juntam) e são excluídos. Só materiais com o mesmo controle (por peça ou por quantidade).
 */
function MergeDialog({
  picks,
  keepId,
  onKeep,
  onOpenChange,
  action,
}: {
  picks: MergePick[];
  keepId: string;
  onKeep: (id: string) => void;
  onOpenChange: (open: boolean) => void;
  action: typeof bulkMergeMaterials;
}) {
  const mixed = new Set(picks.map((pick) => pick.lot)).size > 1;
  const keep = picks.find((pick) => pick.id === keepId);
  const others = picks.length - 1;
  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      action={action}
      title={`Unificar ${picks.length} materiais`}
      submitLabel={keep ? `Unificar em “${keep.name}”` : "Unificar"}
      destructive
      submitDisabled={mixed || !keep}
      hidden={{ materials: JSON.stringify(picks.map((pick) => pick.id)), keepId }}
      description={
        mixed
          ? "As linhas marcadas misturam materiais por peça e por quantidade. Só se unificam materiais com o mesmo controle: desmarque um tipo ou converta antes."
          : `Escolha o material que fica. ${others === 1 ? "O outro passa" : `Os outros ${others} passam`} para ele com lotes ou peças, contagens e histórico como estão, e ${others === 1 ? "é excluído" : "são excluídos"}. O cadastro do que fica não muda. Não dá para desfazer.`
      }
    >
      <fieldset className="m-0 grid min-w-0 gap-1.5 border-0 p-0 sm:col-span-2" disabled={mixed}>
        <legend className="mb-1.5 p-0 text-xs font-medium">Fica</legend>
        <div className="grid max-h-72 gap-1 overflow-y-auto">
          {picks.map((pick) => (
            <label
              key={pick.id}
              className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-muted has-checked:bg-primary/5"
            >
              <input
                type="radio"
                name="keep-choice"
                checked={pick.id === keepId}
                onChange={() => onKeep(pick.id)}
                className="size-4 accent-primary"
              />
              <span className="min-w-0 flex-1">{pick.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{pick.lot ? "por quantidade" : "por peça"}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </ActionDialog>
  );
}

"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconAdjustmentsHorizontal, IconColumns3, IconFilterOff } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@geas/ui/components/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@geas/ui/components/dialog";
import { FilterBar, FilterField, FilterToggle, SearchField } from "@geas/ui/components/filter-bar";
import { OptionSelect, type Option } from "@geas/ui/components/option-controls";
import { COLUMNS_COOKIE, type ColumnId } from "@/lib/inventory/material-list";

const FILTER_KEYS = [
  "q",
  "divisao",
  "familia",
  "alerta",
  "venda",
  "inativos",
  "estado",
  "unitario_de",
  "unitario_ate",
  "qtd_de",
  "qtd_ate",
  "minimo",
  "validade",
];

/**
 * Filtros gerais da lista de materiais, na query string: q, divisao (uma divisão raiz, ou a subdivisão aberta por um
 * subtítulo da lista), familia, alerta (mínimo/validade), venda (Lojinha), inativos; depois os avisos (`specials`).
 * Estado, valor unitário e quantidade se filtram no menu da própria coluna (ColumnMenu). "Limpar filtros" limpa
 * todos. As colunas visíveis ficam num cookie. No celular, tudo menos a busca e os avisos vai para o botão "Filtros".
 */
export function MaterialFilters({
  divisions,
  families,
  columns,
  hidden,
  specials,
  columnMenus,
}: {
  divisions: Option[];
  families: Option[];
  /** Avisos (`AttentionLink`), depois dos filtros e antes de "Limpar filtros". */
  specials?: ReactNode;
  /** Menus das colunas (ordem e filtro), para o diálogo do celular, onde o cabeçalho da tabela não os mostra. */
  columnMenus?: ReactNode;
  /** Colunas que o usuário pode mostrar ou ocultar (Material é fixa). */
  columns: { id: ColumnId; label: string }[];
  hidden: ColumnId[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const apply = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes))
      if (value) next.set(key, value);
      else next.delete(key);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const onSearch = (value: string) => {
    setQ(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => apply({ q: value.trim() || null }), 300);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const [hiddenNow, setHiddenNow] = useState(new Set(hidden));
  const toggleColumn = (id: ColumnId, visible: boolean) => {
    const next = new Set(hiddenNow);
    if (visible) next.delete(id);
    else next.add(id);
    setHiddenNow(next);
    saveHiddenColumns([...next]);
    router.refresh();
  };

  const active = FILTER_KEYS.some((key) => params.get(key));
  const clear = () => {
    setQ("");
    apply(Object.fromEntries(FILTER_KEYS.map((key) => [key, null])));
  };

  const inDialog = FILTER_KEYS.filter((key) => key !== "q" && params.get(key)).length;
  /** Os filtros gerais: na barra e, no celular, dentro de "Filtros" (`prefix` separa os ids). */
  const controls = (prefix: string) => (
    <>
      <FilterField label="Divisão" htmlFor={`${prefix}-division`}>
        <OptionSelect
          id={`${prefix}-division`}
          value={params.get("divisao") ?? ""}
          onValueChange={(value) => apply({ divisao: value || null })}
          options={divisions}
          emptyLabel="Todas"
          className="w-48"
        />
      </FilterField>
      <FilterField label="Família" htmlFor={`${prefix}-family`}>
        <OptionSelect
          id={`${prefix}-family`}
          value={params.get("familia") ?? ""}
          onValueChange={(value) => apply({ familia: value || null })}
          options={families}
          emptyLabel="Todas"
          className="w-44"
        />
      </FilterField>
      <FilterToggle
        pressed={params.get("alerta") === "1"}
        onPressedChange={(pressed) => apply({ alerta: pressed ? "1" : null })}
      >
        Só com alerta
      </FilterToggle>
      <FilterToggle
        pressed={params.get("venda") === "1"}
        onPressedChange={(pressed) => apply({ venda: pressed ? "1" : null })}
      >
        Só à venda
      </FilterToggle>
      <FilterToggle
        pressed={params.get("inativos") === "1"}
        onPressedChange={(pressed) => apply({ inativos: pressed ? "1" : null })}
      >
        Mostrar inativos
      </FilterToggle>
    </>
  );

  return (
    <FilterBar
      end={
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" className="max-sm:hidden" />}>
            <IconColumns3 data-icon="inline-start" /> Colunas
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Colunas visíveis</DropdownMenuLabel>
              {columns.map((column) => (
                <DropdownMenuCheckboxItem
                  key={column.id}
                  checked={!hiddenNow.has(column.id)}
                  onCheckedChange={(checked) => toggleColumn(column.id, checked)}
                >
                  {column.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      }
    >
      <SearchField
        label="Buscar material por nome, descrição, família, observação ou etiqueta"
        placeholder="Buscar nome, família, etiqueta…"
        value={q}
        onChange={(event) => onSearch(event.target.value)}
      />
      <div className="contents max-sm:hidden">{controls("filter")}</div>
      <Dialog confirmDiscard={false}>
        <DialogTrigger render={<Button variant="outline" className="sm:hidden" />}>
          <IconAdjustmentsHorizontal data-icon="inline-start" /> Filtros
          {inDialog > 0 && <span className="num"> ({inDialog})</span>}
        </DialogTrigger>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Filtros</DialogTitle>
          </DialogHeader>
          <div className="flex flex-wrap items-center gap-2">{controls("dialog")}</div>
          {columnMenus && (
            <div
              className="grid justify-items-start gap-3 border-t pt-3 text-sm"
              role="group"
              aria-label="Ordem e filtros por coluna"
            >
              {columnMenus}
            </div>
          )}
        </DialogContent>
      </Dialog>
      {specials}
      {active && (
        <Button variant="ghost" onClick={clear}>
          <IconFilterOff data-icon="inline-start" /> Limpar filtros
        </Button>
      )}
    </FilterBar>
  );
}

/** Colunas ocultas num cookie de um ano, lido pela página no servidor (sem pulo ao carregar). */
function saveHiddenColumns(ids: ColumnId[]) {
  document.cookie = `${COLUMNS_COOKIE}=${ids.join(",")}; path=/inventario; max-age=31536000; samesite=lax`;
}

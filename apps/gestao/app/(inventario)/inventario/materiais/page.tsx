import { Link } from "@geas/ui/components/link";
import { cookies } from "next/headers";
import {
  IconAlertTriangle,
  IconArrowsSort,
  IconClipboardCheck,
  IconPlus,
  IconPrinter,
  IconShoppingBag,
} from "@tabler/icons-react";
import { PageBody, PageHeader } from "@geas/ui";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { EmptyState } from "@geas/ui/components/empty-state";
import { buttonVariants } from "@geas/ui/components/button";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableCaption, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { cn } from "@geas/ui/lib/utils";
import type { Option } from "@geas/ui/components/option-controls";
import { AppHeader } from "@/components/inventory/app-header";
import { ColumnMenu, type ColumnFilter } from "@/components/inventory/materials/column-menu";
import { HEAD_TRIGGER, HeadIcons } from "@/components/shell/column-head";
import { rootOf, subtree, type LocationPath } from "@/lib/inventory/locations";
import {
  COLUMNS_COOKIE,
  COLUMN_LABELS,
  CONDITION_RANK,
  EXPIRY_LABELS,
  MINIMUM_LABELS,
  compareLines,
  hiddenColumns,
  matchesFilters,
  materialsHref,
  parseListState,
  type ColumnId,
  type ListLine,
  type SortDir,
  type SortKey,
} from "@/lib/inventory/material-list";
import {
  listedMaterial,
  stockLine,
  type ListRow,
  type ListedMaterial,
  type ListedPlace,
} from "@/lib/inventory/material-rows";
import type { MaterialRow, StockRow } from "@/lib/inventory/model";
import { stockPermissions, type StockPermissions } from "@/lib/inventory/access";
import * as families from "@/lib/server/inventory/families";
import * as locations from "@/lib/server/inventory/locations";
import * as materialsData from "@/lib/server/inventory/materials";
import * as movementsData from "@/lib/server/inventory/movements";
import { MaterialFilters } from "@/components/inventory/materials/material-filters";
import { MaterialRows } from "@/components/inventory/materials/material-rows";
import { StockEditor } from "@/components/inventory/materials/stock-editor";
import { BulkSelection } from "@/components/inventory/materials/bulk";
import { RememberList } from "@/components/shell/last-list";
import { IconSprite } from "@/components/shell/icon-sprite";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { cvCols } from "@/components/shell/cv-rows";
import { CONDITION_LABELS, EXPIRY_WARNING_DAYS, daysUntil, type Condition } from "@/lib/inventory/vocabulary";
import { formatCents } from "@/lib/format";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Materiais" };

type Line = ListLine & StockRow & { material: MaterialRow };

type Search = Record<string, string | undefined>;

export default async function Materials({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  const can = stockPermissions(member);
  const state = parseListState(params);

  // Contagens dos dois anos anteriores (conferência / planilha); cada coluna só existe se houver contagem.
  const currentYear = Number(new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 4));
  const years = [currentYear - 1, currentYear - 2] as const;

  const [materialData, stock, paths, familyOptions, counts, cookieStore, toReview, positions] = await Promise.all([
    materialsData.list(db, groupId, {
      includeInactive: params.inativos === "1",
      familyId: params.familia,
      search: params.q,
    }),
    materialsData.stockByLocation(db, groupId),
    locations.listPaths(db, groupId),
    families.listOptions(db, groupId),
    materialsData.countsOfYears(db, groupId, [...years]),
    cookies(),
    can.review ? movementsData.pendingCount(db, groupId) : Promise.resolve(0),
    materialsData.positions(db, groupId),
  ]);

  // Colunas: as que existem (anos com contagem) menos as que o usuário ocultou.
  const yearColumns: [ColumnId, number][] = [
    ["anterior1", years[0]],
    ["anterior2", years[1]],
  ];
  const available: { id: ColumnId; label: string }[] = [
    { id: "estado", label: COLUMN_LABELS.estado },
    { id: "quantidade", label: COLUMN_LABELS.quantidade },
    ...yearColumns
      .filter(([, year]) => (counts.get(year)?.size ?? 0) > 0)
      .map(([id, year]) => ({ id, label: `Contagem ${year}` })),
    { id: "validade", label: COLUMN_LABELS.validade },
    { id: "unitario", label: COLUMN_LABELS.unitario },
    { id: "total", label: COLUMN_LABELS.total },
  ];
  const hidden = hiddenColumns(cookieStore.get(COLUMNS_COOKIE)?.value);
  const columns = available.filter((column) => !hidden.has(column.id)).map((column) => column.id);
  const yearOf: Partial<Record<ColumnId, number>> = Object.fromEntries(yearColumns);

  // Local macro (aba): a raiz da divisão pedida, ou "Todos".
  const roots = paths.filter((row) => row.depth === 0 && row.active);
  const selected = params.divisao ? paths.find((row) => row.id === params.divisao) : undefined;
  // Sem divisão escolhida, a aba é "Todos" (todos os locais, com os materiais sem estoque no fim).
  const showAll = !selected;
  const root = selected ? rootOf(paths, selected.id) : undefined;
  const scope: LocationPath[] = selected ? subtree(paths, selected.id) : root ? subtree(paths, root.id) : paths;

  // Alerta conta pelo total do material (mínimo e validade de todas as divisões), como no alerta do Início.
  const alerting = (m: MaterialRow) =>
    m.below_minimum || (m.next_expiry !== null && daysUntil(m.next_expiry) <= EXPIRY_WARNING_DAYS);
  const materials = new Map(materialData.filter((m) => params.alerta !== "1" || alerting(m)).map((m) => [m.id, m]));
  // "Só à venda" (Lojinha, 021): linhas (material × divisão) com algum lote à venda.
  const onlySale = params.venda === "1";
  const previousOf = (materialId: string, locationId: string): [number | null, number | null] => [
    counts.get(years[0])?.get(`${materialId}|${locationId}`) ?? null,
    counts.get(years[1])?.get(`${materialId}|${locationId}`) ?? null,
  ];
  const byLocation = new Map<string, Line[]>();
  for (const row of stock) {
    const material = materials.get(row.material_id);
    if (!material || (onlySale && !row.sale_quantity)) continue;
    const line: Line = {
      ...row,
      material,
      previous: previousOf(row.material_id, row.location_id),
      position: positions.get(`${row.location_id}|${row.material_id}`) ?? null,
    };
    if (!matchesFilters(line, state)) continue;
    byLocation.set(row.location_id, [...(byLocation.get(row.location_id) ?? []), line]);
  }
  // Ordem escolhida no cabeçalho, dentro de cada divisão (a árvore não muda).
  const order = compareLines(state.sort, state.dir);
  // Divisões com material, mais as superiores delas (subtítulo de cada nível, mesmo sem material próprio).
  const filled = scope.filter((location) => byLocation.has(location.id));
  const visible = new Set(filled.flatMap((location) => location.ancestors));
  const groups = scope
    .filter((location) => visible.has(location.id))
    .map((location) => ({ location, lines: (byLocation.get(location.id) ?? []).sort(order) }));
  const withStock = new Set(stock.map((row) => row.material_id));
  const noStock: Line[] =
    showAll && !onlySale
      ? [...materials.values()]
          .filter((m) => !withStock.has(m.id))
          .map((material): Line => ({
            material_id: material.id,
            location_id: "",
            quantity: 0,
            value_cents: 0,
            next_expiry: null,
            worst_condition: null,
            conditions: {},
            min_unit_cents: null,
            max_unit_cents: null,
            material,
            previous: [null, null],
          }))
          .filter((line) => matchesFilters(line, state))
          .sort(order)
      : [];

  const lines = groups.flatMap((group) => group.lines);
  const distinct = new Set([...lines.map((line) => line.material_id), ...noStock.map((line) => line.material_id)]).size;
  const total = lines.reduce((sum, line) => sum + Number(line.value_cents), 0);

  // Esta lista com tudo o que está na URL: memorizada na aba para detalhes, edição, cadastro e ordenação voltarem para ela.
  const here = materialsHref(params);
  // Abas mantêm busca, filtros e ordem; trocam só o local.
  const hrefFor = (divisao?: string) => materialsHref({ ...params, divisao });
  // Padrão: a ordem escolhida em cada divisão. Material: ordem do local → A→Z → Z→A → ordem do local.
  const sortHref = (key: SortKey) => {
    if (key === "material" && state.sort === "material" && state.dir === "desc")
      return materialsHref({ ...params, ordem: undefined, dir: undefined });
    const dir: SortDir = state.sort === key && state.dir === "asc" ? "desc" : "asc";
    return materialsHref({ ...params, ordem: key, dir: dir === "asc" ? undefined : dir });
  };
  const sortProps = (key: SortKey) => ({ active: state.sort === key, dir: state.dir, href: sortHref(key) });
  // Filtro de divisão: as raízes; a subdivisão aberta por um subtítulo entra como opção, com o caminho.
  const divisionOptions = [
    ...roots.map((row) => ({ value: row.id, label: row.name })),
    ...(selected && selected.depth > 0 ? [{ value: selected.id, label: selected.path }] : []),
  ];
  const heading = showAll
    ? "Todas as divisões"
    : selected && selected.depth > 0
      ? selected.path
      : (root?.name ?? "Materiais");
  const canSelect = can.move || can.edit || can.sell;
  // Ordenar os materiais de uma divisão, só na ordem do local: a tela de ordem volta para esta lista.
  const orderHref = (locationId: string) =>
    can.configure && state.sort === "posicao" && byLocation.has(locationId)
      ? `/inventario/materiais/ordenar?divisao=${locationId}`
      : undefined;
  const span = columns.length + 1 + (canSelect ? 1 : 0);
  // Filtro ativo além da aba (busca, colunas, "só à venda"): o vazio oferece limpar, mantendo a divisão.
  const clearHref = materialsHref({ divisao: params.divisao });
  const filtered = materialsHref({ ...params, ordem: undefined, dir: undefined }) !== clearHref;
  // Edição em massa: divisões ativas (na ordem da árvore) e famílias para os diálogos da barra de ações.
  const locationOptions = paths.filter((row) => row.active).map((row) => ({ value: row.id, label: row.path }));
  // Linhas da tabela em sequência (subtítulos e materiais). Material e divisão vão uma vez cada em listas próprias, e a
  // linha aponta para eles pela posição: um material se repete em cada divisão em que está.
  const listed: ListedMaterial[] = [];
  const places: ListedPlace[] = [];
  const materialIndex = new Map<string, number>();
  const placeIndex = new Map<string, number>();
  const toRow = (line: Line): ListRow => {
    let m = materialIndex.get(line.material_id);
    if (m === undefined) {
      m = listed.push(listedMaterial(line.material)) - 1;
      materialIndex.set(line.material_id, m);
    }
    return stockLine(line, m, placeIndex.get(line.location_id));
  };
  const rows: ListRow[] = [
    ...groups.flatMap(({ location, lines: groupLines }): ListRow[] => {
      placeIndex.set(location.id, places.push({ id: location.id, path: location.path, depth: location.depth }) - 1);
      const heading: ListRow = {
        group: location.name,
        ...(location.depth > 0 && { depth: location.depth, href: hrefFor(location.id) }),
        ...(orderHref(location.id) && { orderHref: orderHref(location.id) }),
      };
      return [...(location.depth > 0 || showAll ? [heading] : []), ...groupLines.map(toRow)];
    }),
    ...(noStock.length > 0 ? [{ group: "Sem estoque" }] : []),
    ...noStock.map(toRow),
  ];

  return (
    <div className="shell">
      <RememberList scope="materiais" href={here} />
      <AppHeader current="/inventario/materiais" member={member} />
      <PageBody>
        <PageHeader
          title="Materiais"
          crumbs={[{ label: "Inventário", href: "/inventario" }, { label: "Materiais" }]}
          description="Tudo o que o grupo tem, por divisão: um material em várias divisões aparece em cada uma, com a quantidade de lá."
          actions={
            <>
              {/* PDF de conferência da aba atual (Todos ou a divisão), com a ordem escolhida e colunas para contar à mão. */}
              <a
                href={`/inventario/relatorios/conferencia${selected ? `?divisao=${selected.id}` : ""}`}
                target="_blank"
                rel="noopener"
                className={buttonVariants({ variant: "outline", size: "lg" })}
                title="Folha de conferência em PDF, na ordem de cada divisão"
              >
                <IconPrinter data-icon="inline-start" /> Imprimir
              </a>
              {can.edit && (
                <Link href="/inventario/materiais/novo" className={buttonVariants({ size: "lg" })}>
                  <IconPlus data-icon="inline-start" /> Novo material
                </Link>
              )}
            </>
          }
        >
          <MaterialFilters
            divisions={divisionOptions}
            families={familyOptions}
            columns={available}
            hidden={[...hidden]}
            columnMenus={columns
              .filter((id) => COLUMN_FILTERS[id])
              .map((id) => (
                <ColumnMenu
                  key={id}
                  label={HEADS[id].label}
                  sortKey={id}
                  filter={COLUMN_FILTERS[id]!}
                  sortLabels={SORT_LABELS[id] ?? ["Crescente", "Decrescente"]}
                />
              ))}
            specials={
              toReview > 0 && (
                <AttentionLink
                  href="/inventario/movimentacoes?revisao=para_revisar"
                  icon={<IconClipboardCheck />}
                  title="Movimentações ainda não revisadas: abre Movimentações"
                >
                  {toReview} para revisar
                </AttentionLink>
              )
            }
          />
        </PageHeader>
        <SectionCard>
          <SectionHeader
            title={heading}
            description={
              selected && selected.depth > 0 && root ? (
                <>
                  Só esta divisão e o que está dentro dela.{" "}
                  <Link href={hrefFor(root.id)} className="font-semibold text-primary hover:underline">
                    Ver {root.name} inteiro
                  </Link>
                </>
              ) : undefined
            }
          >
            <SectionCount>
              {distinct} {distinct === 1 ? "material" : "materiais"} · valor total{" "}
              <span className="num">{formatCents(total)}</span>
            </SectionCount>
            {root && selected?.depth === 0 && orderHref(root.id) && (
              <Link href={orderHref(root.id)!} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <IconArrowsSort data-icon="inline-start" /> Ordenar {root.name}
              </Link>
            )}
          </SectionHeader>
          {/* A tabela fica mesmo vazia: o cabeçalho tem os menus das colunas, para desfazer o filtro. Corpo em blocos
            (`cv-table`/`cv-rows` do tema): o navegador pula os que estão fora da tela. */}
          <IconSprite icons={SPRITE} />
          <EditorFrame
            can={can}
            canSelect={canSelect}
            listKey={here}
            locations={locationOptions}
            families={familyOptions}
          >
            <div className="overflow-x-auto">
              <Table
                className={cn(
                  "cv-table min-w-190 max-sm:min-w-0",
                  canSelect
                    ? "max-sm:[--cv-cols:2.25rem_minmax(0,1fr)_7.5rem]!"
                    : "max-sm:[--cv-cols:minmax(0,1fr)_7.5rem]!",
                  MAT_BODY,
                )}
                style={cvCols([
                  ...(canSelect ? ["2.25rem"] : []),
                  "minmax(12rem, 1fr)",
                  ...columns.map((id) => HEADS[id].track),
                ])}
              >
                <TableCaption className="sr-only">
                  Materiais por divisão; a ordem escolhida vale dentro de cada divisão
                </TableCaption>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {canSelect && (
                      <TableHead className={cn("w-9 px-1! text-center")}>
                        <input
                          type="checkbox"
                          data-sel-all=""
                          aria-label="Selecionar todas as linhas da lista"
                          title="Selecionar todas (Shift + clique numa linha marca o intervalo)"
                          className="size-4 cursor-pointer align-middle accent-primary"
                        />
                      </TableHead>
                    )}
                    <SortHead label="Material" {...sortProps("material")} />
                    {columns.map((id) =>
                      COLUMN_FILTERS[id] ? (
                        <TableHead
                          key={id}
                          className={cn(HEADS[id].className, id !== "quantidade" && "max-sm:hidden")}
                          aria-sort={state.sort === id ? (state.dir === "asc" ? "ascending" : "descending") : undefined}
                        >
                          <ColumnMenu
                            label={HEADS[id].label}
                            sortKey={id}
                            filter={COLUMN_FILTERS[id]}
                            sortLabels={SORT_LABELS[id] ?? ["Crescente", "Decrescente"]}
                            align={HEADS[id].className.includes("text-right") ? "end" : "start"}
                          />
                        </TableHead>
                      ) : (
                        <SortHead
                          key={id}
                          {...sortProps(id)}
                          className={cn(HEADS[id].className, "max-sm:hidden")}
                          label={yearOf[id] ? String(yearOf[id]) : HEADS[id].label}
                          title={yearOf[id] ? `Contagem de ${yearOf[id]}` : undefined}
                        />
                      ),
                    )}
                  </TableRow>
                </TableHeader>
                <MaterialRows
                  rows={rows}
                  materials={listed}
                  locations={places}
                  columns={columns}
                  canSelect={canSelect}
                  groupSpan={span}
                />
              </Table>
            </div>
            {rows.length === 0 &&
              (filtered ? (
                <EmptyState
                  art="filtered"
                  title="Nenhum material com estes filtros."
                  description="Mude a busca ou os filtros das colunas, ou limpe tudo para ver a lista inteira."
                  action={
                    <Link href={clearHref} className={buttonVariants({ variant: "outline" })}>
                      Limpar filtros
                    </Link>
                  }
                />
              ) : (
                <EmptyState
                  art="start"
                  title={showAll ? "Nenhum material cadastrado ainda." : "Nenhum material nesta divisão."}
                  description={
                    can.edit
                      ? "Cadastre um material com a primeira entrada, ou carregue a planilha do inventário em Importar."
                      : undefined
                  }
                  action={
                    can.edit && (
                      <Link href="/inventario/materiais/novo" className={buttonVariants()}>
                        Novo material
                      </Link>
                    )
                  }
                />
              ))}
          </EditorFrame>
        </SectionCard>
      </PageBody>
    </div>
  );
}

/** Cabeçalho de cada coluna: rótulo, largura e alinhamento. */
const HEADS: Record<ColumnId, { label: string; className: string; track: string }> = {
  estado: { label: "Estado", className: "w-32", track: "8rem" },
  quantidade: {
    label: "Quantidade",
    className: "w-28 text-center max-sm:w-auto max-sm:px-1 max-sm:tracking-normal",
    track: "7rem",
  },
  anterior1: { label: "", className: "w-20 text-center", track: "5rem" },
  anterior2: { label: "", className: "w-20 text-center", track: "5rem" },
  validade: { label: "Validade", className: "w-36", track: "9rem" },
  unitario: { label: "Valor unitário", className: "w-36 text-right", track: "9rem" },
  total: { label: "Valor total", className: "w-32 text-right", track: "8rem" },
};

/** Colunas com menu (ordem + filtro), como na planilha; as outras ordenam com um clique no cabeçalho. */
const optionsOf = <T extends string>(labels: Record<T, string>, order = Object.keys(labels) as T[]) =>
  order.map((value) => ({ value, label: labels[value] }));
const COLUMN_FILTERS: Partial<Record<ColumnId, ColumnFilter>> = {
  estado: {
    values: {
      param: "estado",
      title: "Filtrar por valores",
      options: optionsOf(
        CONDITION_LABELS,
        (Object.keys(CONDITION_RANK) as Condition[]).sort((a, b) => CONDITION_RANK[a] - CONDITION_RANK[b]),
      ),
    },
  },
  quantidade: {
    values: { param: "minimo", title: "Estoque mínimo", options: optionsOf(MINIMUM_LABELS) },
    range: { from: "qtd_de", to: "qtd_ate", money: false },
  },
  validade: { values: { param: "validade", title: "Filtrar por validade", options: optionsOf(EXPIRY_LABELS) } },
  unitario: { range: { from: "unitario_de", to: "unitario_ate", money: true } },
};

/** Rótulos das duas ordens no menu da coluna. */
const SORT_LABELS: Partial<Record<ColumnId, [string, string]>> = {
  estado: ["Do melhor ao pior", "Do pior ao melhor"],
  quantidade: ["Do menor ao maior", "Do maior ao menor"],
  validade: ["Vence primeiro", "Vence por último"],
  unitario: ["Do menor ao maior valor", "Do maior ao menor valor"],
};

/** Cabeçalho que ordena: clicar ordena por ele (crescente), clicar de novo inverte. */
function SortHead({
  label,
  title,
  className,
  active,
  dir,
  href,
}: {
  label: string;
  title?: string;
  className?: string;
  active: boolean;
  dir: SortDir;
  href: string;
}) {
  return (
    <TableHead className={cn(className)} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}>
      <Link href={href} scroll={false} title={title} className={cn(HEAD_TRIGGER, active && "text-foreground")}>
        {label}
        {active ? (
          <HeadIcons sorted dir={dir} />
        ) : (
          <IconArrowsSort className="size-3.5 shrink-0 opacity-40" aria-hidden />
        )}
        <span className="sr-only">
          {active
            ? dir === "asc"
              ? ", em ordem crescente. Inverter ordem"
              : ", em ordem decrescente. Inverter ordem"
            : ". Ordenar por esta coluna"}
        </span>
      </Link>
    </TableHead>
  );
}

/** A ficha e o menu de contexto valem também para consulta; seleção em massa exige poder mudar algo. */
const EditorFrame = ({
  can,
  canSelect,
  listKey,
  locations,
  families,
  children,
}: {
  can: StockPermissions;
  canSelect: boolean;
  listKey: string;
  locations: Option[];
  families: Option[];
  children: React.ReactNode;
}) => (
  <StockEditor key={listKey} can={can}>
    {canSelect ? (
      <BulkSelection locations={locations} families={families} can={can}>
        {children}
      </BulkSelection>
    ) : (
      children
    )}
  </StockEditor>
);

const SPRITE = { alert: IconAlertTriangle, sale: IconShoppingBag };

/**
 * Estilo das linhas de material, uma vez só no `<table>` (variantes do Tailwind), e não repetido em cada linha: no App
 * Router cada classe vai duas vezes na página (HTML + payload RSC). As células levam só `data-a` (números tabulares e
 * alinhamento: `c` centro, `r` direita, `q` quantidade, `m` contagem esmaecida) e `data-n` (nome, com quebra); o estado é
 * `data-cond` (as cores de ConditionPill) e as etiquetas `data-tag` (Badge outline); o nome, enquanto a ficha carrega,
 * pulsa (`aria-busy`).
 */
const MAT_BODY = [
  "[&_tr[data-m]]:border-b [&_tr[data-m]]:transition-colors [&_tr[data-m]:hover]:bg-muted/50 [&_tr[data-off]]:opacity-60",
  "[&_tr[data-m]>td]:px-3 [&_tr[data-m]>td]:py-1.5 [&_tr[data-m]>td]:align-middle [&_tr[data-m]>td]:whitespace-nowrap [&_td[data-n]]:whitespace-normal!",
  "[&_td[data-a]]:num [&_td[data-a=c]]:text-center [&_td[data-a=r]]:text-right [&_td[data-a=q]]:text-center [&_td[data-a=q]]:font-semibold [&_td[data-a=m]]:text-center [&_td[data-a=m]]:text-muted-foreground",
  "[&_td[data-a=b]]:px-1! [&_td[data-a=b]]:text-center [&_input[data-sel]]:size-4 [&_input[data-sel]]:cursor-pointer [&_input[data-sel]]:accent-primary [&_input[data-sel]]:align-middle [&_tr[data-m]:has(input[data-sel]:checked)]:bg-primary/5",
  "[&_[data-cond]]:inline-flex [&_[data-cond]]:items-center [&_[data-cond]]:gap-1.5 [&_[data-cond]]:rounded-full [&_[data-cond]]:px-2 [&_[data-cond]]:py-0.5 [&_[data-cond]]:text-xs [&_[data-cond]]:font-medium [&_[data-cond]]:whitespace-nowrap",
  "[&_[data-cond]]:before:size-1.5 [&_[data-cond]]:before:shrink-0 [&_[data-cond]]:before:rounded-full [&_[data-cond]]:before:bg-current [&_[data-cond]]:before:opacity-80 [&_[data-cond]]:before:content-['']",
  "[&_[data-cond=novo]]:bg-success-soft [&_[data-cond=novo]]:text-success [&_[data-cond=novo]]:ring-1 [&_[data-cond=novo]]:ring-success/30 [&_[data-cond=novo]]:ring-inset [&_[data-cond=bom]]:bg-success-soft [&_[data-cond=bom]]:text-success",
  "[&_[data-cond=regular]]:bg-warning-soft [&_[data-cond=regular]]:text-warning [&_[data-cond=manutencao]]:bg-info-soft [&_[data-cond=manutencao]]:text-info",
  "[&_[data-cond=ruim]]:bg-destructive-soft [&_[data-cond=ruim]]:text-destructive [&_[data-cond=inservivel]]:bg-destructive [&_[data-cond=inservivel]]:text-white",
  "[&_[data-tag]]:inline-flex [&_[data-tag]]:h-5 [&_[data-tag]]:items-center [&_[data-tag]]:rounded-full [&_[data-tag]]:border [&_[data-tag]]:border-border [&_[data-tag]]:bg-card [&_[data-tag]]:px-2 [&_[data-tag]]:py-0.5 [&_[data-tag]]:text-2xs [&_[data-tag]]:font-medium [&_[data-tag]]:whitespace-nowrap",
  "[&_[data-material-sheet][aria-busy=true]]:animate-pulse [&_a[data-material-sheet]:hover]:underline [&_[data-e]]:text-muted-foreground [&_[data-qty]]:block [&_[data-qty]]:text-2xs [&_[data-qty]]:font-normal [&_[data-qty]]:text-muted-foreground",
  // no celular, duas alturas: nome e quantidade; embaixo, estado, validade e valor total (o resto fica na ficha)
  "max-sm:[&_tr[data-m]]:flex! max-sm:[&_tr[data-m]]:flex-wrap max-sm:[&_tr[data-m]]:items-center max-sm:[&_tr[data-m]:has(td[data-a=b])]:pl-9 max-sm:[&_tr[data-m]>td[data-a=b]]:-ml-9 max-sm:[&_tr[data-m]>td[data-a=b]]:w-9",
  "max-sm:[&_tr[data-m]>td[data-n]]:w-[calc(100%-7.5rem)] max-sm:[&_tr[data-m]>td[data-a=q]]:w-30 max-sm:[&_tr[data-m]>td:not([data-n],[data-a=b],[data-a=q])]:order-1 max-sm:[&_tr[data-m]>td:not([data-n],[data-a=b],[data-a=q])]:pt-0! max-sm:[&_tr[data-m]>td:not([data-n],[data-a=b],[data-a=q])]:text-xs max-sm:[&_tr[data-m]>td:not([data-n],[data-a=b],[data-a=q])]:pr-0!",
  "max-sm:[&_tr[data-m]>td[data-a=m]]:hidden max-sm:[&_tr[data-m]>td[data-u]]:hidden max-sm:[&_tr[data-m]>td:has(>[data-e])]:hidden max-sm:[&_td[data-v]]:before:text-muted-foreground max-sm:[&_td[data-v]]:before:content-['vence_']",
].join(" ");

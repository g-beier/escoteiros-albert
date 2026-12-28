import { useState } from "react";
import { IconClockExclamation, IconEye, IconPlus } from "@tabler/icons-react";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { FilterBar, FilterField, FilterToggle, SearchField } from "@geas/ui/components/filter-bar";
import { FilterChips } from "@geas/ui/components/filter-chips";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { NoteMark } from "@geas/ui/components/note-mark";
import { ReviewDot } from "@geas/ui/components/review-dot";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { ListCard, StatCard } from "@geas/ui/components/stat-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { DragHandle, DROP_CLASS, useTreeDrag } from "@geas/ui/components/tree-drag";
import { UsersManager } from "@geas/ui/components/users-manager";
import { FILL_COLOR_HEX } from "@geas/ui/lib/fill-colors";
import { personBar } from "@geas/ui/lib/person-bar";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import type { Demo } from "../components";
import { Row } from "../layout";

const VARIANTS = [
  "default",
  "secondary",
  "outline",
  "success",
  "info",
  "caution",
  "warning",
  "destructive",
  "muted",
] as const;

const Badges = () => (
  <Row>
    {VARIANTS.map((variant) => (
      <Badge key={variant} variant={variant}>
        {variant}
      </Badge>
    ))}
  </Row>
);

const ReviewCells = () => (
  <Row>
    <span className="relative flex h-9 w-20 items-center justify-center border text-xs font-semibold">
      SIM
      <ReviewDot />
      <NoteMark />
    </span>
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <ReviewDot place="text" /> Para revisar
    </span>
    <span className="inline-flex items-center gap-1.5 num text-sm">
      24/12/2026 <ReviewDot place="row" />
    </span>
  </Row>
);

function Filters() {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ativos");
  const [alert, setAlert] = useState(false);
  const [shown, setShown] = useState(["alcateia", "tropa"]);
  return (
    <div className="grid gap-3">
      <FilterBar
        end={
          <FilterField label="Agrupar por" htmlFor="v-grupo-por">
            <OptionSelect
              id="v-grupo-por"
              value="mes"
              onValueChange={() => {}}
              options={[{ value: "mes", label: "Mês" }]}
            />
          </FilterField>
        }
      >
        <SearchField
          label="Buscar associado"
          placeholder="Nome, seção ou função"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <FilterField label="Situação" htmlFor="v-situacao">
          <OptionSelect
            id="v-situacao"
            value={status}
            onValueChange={setStatus}
            options={[
              { value: "ativos", label: "Ativos" },
              { value: "todos", label: "Todos" },
            ]}
          />
        </FilterField>
        <FilterToggle count={3} pressed={alert} onPressedChange={setAlert}>
          Só com alerta
        </FilterToggle>
        <AttentionLink href="/revisar" icon={<IconEye />}>
          12 para revisar
        </AttentionLink>
        <AttentionLink href="/vencidos" icon={<IconClockExclamation />} tone="urgent">
          2 vencidos
        </AttentionLink>
      </FilterBar>
      <FilterChips
        label="Seções"
        value={shown}
        onValueChange={setShown}
        items={[
          { value: "alcateia", label: "Alcateia", count: 18, color: FILL_COLOR_HEX.amarelo },
          { value: "tropa", label: "Tropa Escoteira", count: 24, color: FILL_COLOR_HEX.verde },
        ]}
      />
    </div>
  );
}

const MEMBERS = [
  { name: "ANA EXEMPLO", section: "Alcateia", age: 8, color: FILL_COLOR_HEX.amarelo, badge: null },
  { name: "CAIO EXEMPLO", section: "Tropa Escoteira", age: 12, color: FILL_COLOR_HEX.verde, badge: "Revisar" },
  { name: "LIA EXEMPLO", section: "Colaboradora", age: 41, color: FILL_COLOR_HEX.areia, badge: null },
];

function ListTable() {
  return (
    <SectionCard aria-labelledby="v-tabela">
      <SectionHeader title="Associados" titleId="v-tabela">
        <SectionCount>3 ativos</SectionCount>
        <Button>
          <IconPlus data-icon="inline-start" /> Novo associado
        </Button>
      </SectionHeader>
      <Table className="min-w-0">
        <TableHeader>
          <TableRow>
            <TableHead>Nome</TableHead>
            <TableHead>Seção ou função</TableHead>
            <TableHead className="text-right">Idade</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {MEMBERS.map(({ name, section, age, color, badge }) => {
            const bar = personBar(color);
            return (
              <TableRow key={name}>
                <TableCell className={cn("pl-4 font-medium", bar.className)} style={bar.style}>
                  {name} {badge && <Badge variant="caution">{badge}</Badge>}
                </TableCell>
                <TableCell>{section}</TableCell>
                <TableCell className="text-right num">{age}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </SectionCard>
  );
}

const Cards = () => (
  <div className="grid gap-3 sm:grid-cols-2">
    <StatCard label="Saldo em contas" value="R$ 4.320,00" tone="success" />
    <StatCard label="Mensalidades vencidas" value="7" tone="warning" href="/mensalidades" />
    <ListCard title="Últimos lançamentos" titleId="v-ultimos" count={12} href="/lancamentos" linkLabel="Ver todos">
      <ul className="m-0 list-none p-0 text-sm">
        <li className="flex justify-between border-b px-4 py-2">
          Lona 4 × 6 <span className="num">R$ 180,00</span>
        </li>
        <li className="flex justify-between px-4 py-2">
          Camisetas <span className="num">R$ 350,00</span>
        </li>
      </ul>
    </ListCard>
    <ListCard title="Aniversários" titleId="v-aniversarios" empty="Ninguém faz aniversário nesta semana." />
  </div>
);

function Reorder() {
  const [items, setItems] = useState(["Barracas", "Cozinha", "Ferramentas"]);
  const drag = useTreeDrag({
    flat: true,
    touch: true,
    order: items,
    labelOf: (key) => key,
    dropError: (key, target) => (key === target ? "" : null),
    onDrop: (key, target, place) =>
      setItems((all) => {
        const rest = all.filter((item) => item !== key);
        rest.splice(rest.indexOf(target) + (place === "after" ? 1 : 0), 0, key);
        return rest;
      }),
  });
  return (
    <ul className="m-0 list-none overflow-hidden rounded-lg border p-0">
      {items.map((item) => {
        const place = drag.dropFor(item);
        return (
          <li
            key={item}
            {...drag.rowProps(item)}
            className={cn(
              "flex items-center gap-1 border-b px-3 py-1.5 text-sm last:border-b-0",
              place && DROP_CLASS[place],
            )}
          >
            <DragHandle id={item} {...drag.handleProps(item)} />
            {item}
          </li>
        );
      })}
    </ul>
  );
}

const done = async (): Promise<ActionResult> => ({ success: "Só um exemplo: nada foi salvo." });
const Users = () => (
  <UsersManager
    currentUserId="1"
    adminOf={["finance", "tasks"]}
    permissionsPath="/usuarios"
    linksAssociates={false}
    associates={[]}
    actions={{ invite: done, save: done, remove: done }}
    users={[
      {
        userId: "1",
        email: "ana@example.org",
        signedIn: true,
        associateId: null,
        roles: { finance: "admin", inventory: "viewer", associates: "editor", tasks: "admin" },
      },
      {
        userId: "2",
        email: "caio@example.org",
        signedIn: false,
        associateId: null,
        roles: { finance: "none", inventory: "contributor", associates: "none", tasks: "viewer" },
      },
    ]}
  />
);

export const LISTS: Demo[] = [
  { title: "Barra de filtros", of: ["filter-bar", "filter-chips", "attention-link"], wide: true, Example: Filters },
  { title: "Tabela com cor da pessoa", of: ["table", "section-card"], Example: ListTable },
  { title: "Indicadores e listas curtas", of: ["stat-card"], Example: Cards },
  { title: "Selos", of: ["badge"], Example: Badges },
  { title: "Para revisar e observação", of: ["review-dot", "note-mark"], Example: ReviewCells },
  { title: "Ordenar arrastando", of: ["tree-drag"], Example: Reorder },
  { title: "Usuários e papéis", of: ["users-manager"], wide: true, Example: Users },
];

import type { ControlReportInput } from "./control-reports";
import type { ControlAudience, ControlItem, ControlStatus, ControlStatusRow, Directorate } from "./controls";
import { doc10Input, largeDoc10Input } from "./doc10.fixture";

// Nomes fictícios (fixture do Doc 10) com itens de controle e situações. Hoje: 20/11/2026.

const item = (
  id: string,
  name: string,
  directorate: Directorate,
  audiences: ControlAudience[],
  position: number,
  extra: Partial<ControlItem> = {},
): ControlItem => ({
  id,
  name,
  kind: "documento",
  value_kind: "situacao",

  directorate,
  audiences: audiences.map((audience) => ({ audience, initial_status: "pendente" })),
  validity_months: null,
  remove_on_leave: false,
  removal_hint: null,
  removal_url: null,
  active: true,
  position,
  ...extra,
});

export const controlItems: ControlItem[] = [
  item("ficha", "Ficha de associação", "metodos_educativos", ["jovem", "adulto"], 1),
  item("aptidao", "Ficha de aptidão", "metodos_educativos", ["adulto", "responsavel"], 2),
  item("validade", "Validade do registro", "administrativa", ["jovem", "adulto"], 1, { value_kind: "data" }),
  item("whats", "WhatsApp Só Avisos", "comunicacao", ["adulto", "responsavel"], 1, { kind: "canal" }),
  item("velho", "Item desativado", "comunicacao", ["jovem", "adulto", "responsavel"], 2, { active: false }),
];

const status = (
  person: string,
  item_id: string,
  value: ControlStatus,
  extra: Partial<ControlStatusRow> = {},
): ControlStatusRow => ({
  associate_id: person.startsWith("r:") ? null : person,
  relative_id: person.startsWith("r:") ? person.slice(2) : null,
  item_id,
  status: value,
  effective_status: value,
  status_date: null,
  valid_until: null,
  value_year: null,
  note: null,
  updated_at: "2026-01-01T00:00:00Z",
  ...extra,
});
const allOk = (person: string, items: string[]) => items.map((id) => status(person, id, "ok"));
const valid = (person: string) => status(person, "validade", "ok", { valid_until: "2027-03-31" });

export const controlStatuses: ControlStatusRow[] = [
  // Alcateia: Bia em dia, o pai (compartilhado com o Davi) sem WhatsApp; Caio sem nada registrado
  ...allOk("bia", ["ficha"]),
  valid("bia"),
  ...allOk("r:pai", ["aptidao"]),
  status("r:pai", "whats", "pendente"),
  // Tropa: Davi em dia; Isa com a validade vencida; Sol em dia, a mãe (Luana) sem registro no WhatsApp
  ...allOk("davi", ["ficha"]),
  valid("davi"),
  ...allOk("isa", ["ficha"]),
  status("isa", "validade", "ok", { valid_until: "2026-01-01", effective_status: "desatualizado" }),
  ...allOk("sol", ["ficha"]),
  valid("sol"),
  ...allOk("r:roberto", ["aptidao", "whats"]),
  ...allOk("r:ines", ["aptidao", "whats"]),
  ...allOk("r:luana", ["aptidao"]),
  // desligado: ainda no grupo de WhatsApp de jovens? (a remover) e uma pendência antiga, que não conta mais
  status("ex", "ficha", "a_remover"),
  status("ex", "validade", "pendente"),
  // adultos: todos em dia, menos Eva (WhatsApp pendente) e Sara (ficha de aptidão a verificar)
  ...["ana", "rui", "eva", "fis", "hon", "sem", "mae"].flatMap((id) => [
    ...allOk(id, ["ficha", ...(id === "sem" ? [] : ["aptidao"]), ...(id === "eva" ? [] : ["whats"])]),
    valid(id),
  ]),
  status("eva", "whats", "pendente"),
  status("sem", "aptidao", "a_verificar"),
];

export const controlInput: ControlReportInput = {
  associates: doc10Input.associates.map((a) => (a.id === "caio" ? { ...a, registration: "definitivo" } : a)),
  functions: doc10Input.functions,
  sections: doc10Input.sections,
  links: doc10Input.links,
  items: controlItems,
  statuses: controlStatuses,
  today: doc10Input.today,
};

/** Grupo grande (fixture grande do Doc 10, com os itens de verdade em número): a cada 3 pessoas, uma pendência. */
export function largeControlInput(): ControlReportInput {
  const base = largeDoc10Input();
  const directorates: Directorate[] = ["metodos_educativos", "administrativa", "comunicacao"];
  const items = Array.from({ length: 24 }, (_, i) =>
    item(
      `i${i}`,
      i % 5 === 0 ? `Palestra Vamos Falar de Escotismo ${i}` : `Item de controle ${i}`,
      directorates[i % 3],
      i % 4 === 0 ? ["jovem", "adulto", "responsavel"] : i % 2 ? ["adulto"] : ["jovem", "responsavel"],
      i,
    ),
  );
  const people = [
    ...base.associates.map((a) => a.id),
    ...[...new Set(base.links.map((l) => l.relative_id))].map((id) => `r:${id}`),
  ];
  const statuses = people.flatMap((person, p) =>
    items.map((it, i) =>
      status(person, it.id, (p + i) % 3 === 0 ? "pendente" : (p + i) % 7 === 0 ? "desatualizado" : "ok"),
    ),
  );
  return { ...base, items, statuses };
}

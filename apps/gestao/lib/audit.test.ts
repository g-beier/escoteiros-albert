import { describe, expect, it } from "vitest";
import {
  auditChanges,
  auditHref,
  auditQuery,
  describeAudit,
  diffChanges,
  flatChanges,
  readAuditFilters,
  type AuditLogRow,
} from "./audit";

const row = (over: Partial<AuditLogRow>): AuditLogRow => ({
  id: 1,
  created_at: "2026-12-04T12:00:00.000Z",
  action: "control_item.updated",
  entity_type: "control_item",
  entity_id: "aed54423-6f69-4098-abb6-327dd38108ef",
  actor_id: null,
  actor_label: "Fulano",
  entity_label: "Site do grupo",
  entity_live: true,
  item_label: null,
  details: null,
  ...over,
});

describe("histórico por módulo", () => {
  it("antes/depois: só os campos que mudaram, com rótulos e valores legíveis", () => {
    const changes = auditChanges(
      row({
        details: {
          before: { name: "Site", directorate: "comunicacao", active: true, position: 3 },
          after: { name: "Site", directorate: "financeira", active: false, position: 1 },
        },
      }),
      "associados",
    );
    expect(changes).toEqual([
      { label: "Diretoria", before: "Comunicação", after: "Financeira" },
      { label: "Ativo", before: "Sim", after: "Não" },
      { label: "Posição", before: "3", after: "1" },
    ]);
  });

  it("item arrastado para outra diretoria", () => {
    const changes = auditChanges(
      row({
        action: "control_item.placed",
        details: { from: 2, to: 1, from_directorate: "comunicacao", to_directorate: "administrativa" },
      }),
      "associados",
    );
    expect(changes).toEqual([
      { label: "Diretoria", before: "Comunicação", after: "Administrativa" },
      { label: "Posição", before: "2", after: "1" },
    ]);
  });

  it("evento sem antes/depois: pares de/para e campos, sem ids", () => {
    const changes = auditChanges(
      row({
        action: "associate.moved",
        entity_type: "associate",
        details: { date: "2026-12-04", from_branch: "escoteiro", to_branch: "senior", to_section_id: null },
      }),
      "associados",
    );
    expect(changes).toEqual([
      { label: "Data", after: "04/12/2026" },
      { label: "Ramo", before: "Escoteiro", after: "Sênior" },
    ]);
  });

  it("situação do controle mostra o item", () => {
    const changes = auditChanges(
      row({
        action: "control_status.set",
        entity_type: "associate",
        item_label: "Ficha médica",
        details: { before: null, after: { status: "ok", note: "entregue", item_id: "x" } },
      }),
      "associados",
    );
    expect(changes).toEqual([
      { label: "Item", after: "Ficha médica" },
      { label: "Situação", before: "—", after: "OK" },
      { label: "Observação", before: "—", after: "entregue" },
    ]);
  });

  it("título, tipo e link", () => {
    const [item] = describeAudit([row({ action: "control_item.created" })], "associados");
    expect(item).toMatchObject({ title: "Criou", kind: "Item de controle", name: "Site do grupo", href: null });
    expect(auditHref("associate", "aed54423-6f69-4098-abb6-327dd38108ef", false)).toBeNull();
    expect(auditHref("ledger_entry", "aed54423-6f69-4098-abb6-327dd38108ef", false)).toBe(
      "/financeiro/lancamentos/aed54423-6f69-4098-abb6-327dd38108ef",
    );
  });

  it("filtros da URL: tipo do módulo, datas e página válidas", () => {
    const filters = readAuditFilters("associados", { tipo: "task", de: "2026-12-01", ate: "ontem", antes: "40" });
    expect(filters).toMatchObject({ entityType: null, from: "2026-12-01", to: null, before: 40 });
    expect(auditQuery({ ...filters, entityType: "control_item" }, { antes: "10" })).toBe(
      "?tipo=control_item&de=2026-12-01&antes=10",
    );
  });
  it("não mostra ids nem o código interno da ação", () => {
    const members = ["aed54423-6f69-4098-abb6-327dd38108ef", "0be52c40-3fa6-4e80-8d59-edb6e01cc0f2"];
    expect(diffChanges({ members: [] }, { members }, "acoes")).toEqual([
      { label: "Membros", before: "—", after: "2 registros" },
    ]);
    expect(flatChanges({ action: "unit_updated", unit_value_cents: 15990 }, "inventario")).toEqual([
      { label: "Valor unitário", after: expect.stringMatching(/^R\$\s159,90$/) },
    ]);
  });
  it("plano de formação: situação, tipo de curso e listas legíveis", () => {
    expect(
      diffChanges(
        { training_status: "previsto", training_category: "intermediario", training_lines: [] },
        {
          training_status: "nao_realizado",
          training_category: "encontro",
          training_lines: ["escotista lobinho nível 1 curso 2"],
        },
        "associados",
      ),
    ).toEqual([
      { label: "Situação", before: "Previsto", after: "Não realizado" },
      { label: "Tipo de curso", before: "Intermediário", after: "Encontro de Capacitação" },
      { label: "Situação formativa", before: "—", after: "escotista lobinho nível 1 curso 2" },
    ]);
  });
});

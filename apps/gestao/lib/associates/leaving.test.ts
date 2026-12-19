import { describe, expect, it } from "vitest";
import {
  pendencyView,
  pendingOwners,
  removalByItem,
  removalGroups,
  removalProgress,
  type LeavePerson,
  type LeaveRelative,
  type LeaveStatus,
  type RemovalItem,
} from "./leaving";

const item = (id: string, name: string): RemovalItem => ({
  id,
  name,
  directorate: "comunicacao",
  kind: "canal",
  removal_hint: null,
  removal_url: null,
});
const whats = item("w", "WhatsApp Só Avisos");
const paxtu = item("p", "Paxtu");
const items = [whats, paxtu];
const status = (
  who: { a?: string; r?: string },
  itemId: string,
  s: LeaveStatus["status"],
  date: string | null = null,
) => ({
  associateId: who.a ?? null,
  relativeId: who.r ?? null,
  itemId,
  status: s,
  statusDate: date,
});

describe("acessos no desligamento", () => {
  const ana: LeavePerson = { id: "ana", name: "Ana Souza", active: true, leftOn: null, enteredOn: "2020-01-01" };
  const bia: LeavePerson = { id: "bia", name: "Bia Souza", active: true, leftOn: null, enteredOn: "2020-01-01" };
  const mae: LeaveRelative = {
    id: "mae",
    name: "Carla Souza",
    links: [
      { associateId: "ana", kinship: "mae", kinshipNote: null },
      { associateId: "bia", kinship: "mae", kinshipNote: null },
    ],
    staysInGroup: false,
  };

  it("antes de desligar: o que tem acesso vai ficar a remover; responsável de irmãos aparece uma vez", () => {
    const groups = removalGroups([ana, bia], [mae], items, [
      status({ a: "ana" }, "w", "ok"),
      status({ a: "ana" }, "p", "pendente"), // sem acesso: não entra
      status({ a: "bia" }, "w", "convidado"),
      status({ r: "mae" }, "w", "ok"),
    ]);
    expect(groups.map((g) => [g.key, g.tasks.map((t) => `${t.item.id}:${t.state}`)])).toEqual([
      ["a:ana", ["w:vai_remover"]],
      ["r:mae", ["w:vai_remover"]],
      ["a:bia", ["w:vai_remover"]],
    ]);
    expect(groups[1]!.relation).toEqual({ kinship: "Mãe", of: ["Ana Souza", "Bia Souza"] });
  });

  it("responsável que fica no grupo (outro jovem ativo ou associado) não sai junto", () => {
    const groups = removalGroups([ana], [{ ...mae, staysInGroup: true }], items, [status({ r: "mae" }, "w", "ok")]);
    expect(groups).toEqual([]);
  });

  it("depois de desligar: a remover e o removido desde a saída; removido antigo não conta", () => {
    const left = { ...ana, active: false, leftOn: "2026-12-10" };
    const groups = removalGroups([left], [mae], items, [
      status({ a: "ana" }, "w", "removido", "2026-12-11"),
      status({ a: "ana" }, "p", "removido", "2025-01-01"),
      status({ r: "mae" }, "w", "a_remover", "2026-12-10"),
    ]);
    expect(groups.map((g) => [g.key, g.tasks.map((t) => `${t.item.id}:${t.state}`)])).toEqual([
      ["a:ana", ["w:removido"]],
      ["r:mae", ["w:a_remover"]],
    ]);
    expect(removalProgress(groups)).toEqual({ done: 1, total: 2, pending: 1 });
    // desmarcar volta à data do desligamento (o responsável herda a do jovem)
    expect(groups.map((g) => g.leftOn)).toEqual(["2026-12-10", "2026-12-10"]);
    // o aviso do perfil diz de quem é o que falta
    expect(pendingOwners(groups)).toEqual({ self: 0, relatives: ["mãe"] });
  });

  it("por acesso: cada item com as pessoas, na ordem dos itens", () => {
    const groups = removalGroups([ana, bia], [mae], items, [
      status({ a: "ana" }, "w", "ok"),
      status({ a: "ana" }, "p", "ok"),
      status({ a: "bia" }, "w", "ok"),
      status({ r: "mae" }, "w", "ok"),
    ]);
    expect(removalByItem(groups).map((e) => [e.item.id, e.rows.map((r) => r.group.key)])).toEqual([
      ["w", ["a:ana", "r:mae", "a:bia"]],
      ["p", ["a:ana"]],
    ]);
  });

  it("parentesco 'outro' usa a descrição", () => {
    const tia: LeaveRelative = {
      id: "tia",
      name: "Dora",
      links: [{ associateId: "ana", kinship: "outro", kinshipNote: "Tia" }],
      staysInGroup: false,
    };
    expect(removalGroups([ana], [tia], items, [status({ r: "tia" }, "p", "ok")])[0]!.relation).toEqual({
      kinship: "Tia",
      of: ["Ana Souza"],
    });
  });

  it("pendências: sem acesso ao Financeiro sempre pede conferir; com acesso, só quando há", () => {
    expect(pendencyView(false, [])).toBe("sem_acesso");
    expect(pendencyView(true, [{ associateId: "ana", overdueMonths: 0, openDebtCents: 0 }])).toBe("nada");
    expect(pendencyView(true, [{ associateId: "ana", overdueMonths: 2, openDebtCents: 0 }])).toBe("lista");
    expect(pendencyView(true, [{ associateId: "ana", overdueMonths: 0, openDebtCents: 3500 }])).toBe("lista");
  });
});

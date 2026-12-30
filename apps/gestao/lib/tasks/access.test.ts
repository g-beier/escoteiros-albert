import { describe, expect, it } from "vitest";
import type { Permission } from "@/lib/permissions";
import type { PlanStatus } from "@/lib/tasks/model";
import {
  canEditEvent,
  canEditTask,
  canMarkTask,
  creatableKinds,
  formAccess,
  lockedYearNote,
  permittedSettings,
  type TaskViewer,
} from "./access";

const viewer = (...held: Permission[]): TaskViewer => ({ can: (code) => held.includes(code), user: { id: "eu" } });
const item = (mine: boolean, createdBy = "outra", kind = "mes", planStatus: PlanStatus = "rascunho") => ({
  mine,
  createdBy,
  kind,
  planStatus,
});

describe("quem mexe nas ações", () => {
  it("o Histórico pede ver as Ações e historico:ver", () => {
    expect(permittedSettings(viewer("acoes:ver", "acoes:revisar-acoes"))).toEqual([]);
    expect(permittedSettings(viewer("acoes:ver", "historico:ver"))).toEqual(["historico"]);
  });

  it("marca as suas, ou todas", () => {
    expect(canMarkTask(viewer("acoes:marcar-minhas"), item(true))).toBe(true);
    expect(canMarkTask(viewer("acoes:marcar-minhas"), item(false))).toBe(false);
    expect(canMarkTask(viewer("acoes:marcar-todas"), item(false))).toBe(true);
    expect(canMarkTask(viewer("acoes:criar"), item(true))).toBe(false);
  });

  it("quem cria muda o que criou ou responde", () => {
    const creator = viewer("acoes:criar");
    expect(canEditTask(creator, item(false, "eu"))).toBe(true);
    expect(canEditTask(creator, item(true))).toBe(true);
    expect(canEditTask(creator, item(false))).toBe(false);
    expect(canEditEvent(creator, item(false))).toBe(false);
  });

  it("mudar eventos vale para a ação do evento, não para as outras", () => {
    const events = viewer("acoes:criar", "acoes:editar-eventos");
    expect(canEditEvent(events, item(false))).toBe(true);
    expect(canEditTask(events, item(false, "outra", "evento"))).toBe(true);
    expect(canEditTask(events, item(false))).toBe(false);
    expect(canEditEvent(viewer("acoes:criar", "acoes:editar-acoes"), item(false))).toBe(false);
  });
});

describe("a trava do ano", () => {
  const creator = viewer("acoes:criar", "acoes:marcar-minhas");
  const tasksEditor = viewer("acoes:criar", "acoes:editar-acoes");
  const eventsEditor = viewer("acoes:criar", "acoes:editar-eventos");
  const all = viewer(
    "acoes:criar",
    "acoes:editar-acoes",
    "acoes:editar-eventos",
    "acoes:marcar-todas",
    "acoes:planejar",
  );

  it("aprovado: quem só cria continua marcando, mas não cria nem muda o que é seu", () => {
    const own = item(true, "eu", "mes", "aprovado");
    expect(canMarkTask(creator, own)).toBe(true);
    expect(canEditTask(creator, own)).toBe(false);
    expect(canEditEvent(creator, own)).toBe(false);
    expect(creatableKinds(creator, "aprovado")).toEqual([]);
  });

  it("aprovado: a coordenação cria e muda o que a permissão dela alcança", () => {
    expect(creatableKinds(tasksEditor, "aprovado")).toEqual(["mes", "sem_data", "continua"]);
    expect(creatableKinds(eventsEditor, "aprovado")).toEqual(["evento"]);
    expect(canEditTask(tasksEditor, item(false, "outra", "mes", "aprovado"))).toBe(true);
    expect(canEditTask(eventsEditor, item(false, "outra", "mes", "aprovado"))).toBe(false);
    expect(canEditTask(eventsEditor, item(false, "outra", "evento", "aprovado"))).toBe(true);
    expect(canEditEvent(eventsEditor, item(false, "outra", "evento", "aprovado"))).toBe(true);
    expect(canEditEvent(tasksEditor, item(false, "outra", "evento", "aprovado"))).toBe(false);
  });

  it("encerrado: ninguém cria, muda nem marca", () => {
    const own = item(true, "eu", "evento", "encerrado");
    expect([canMarkTask(all, own), canEditTask(all, own), canEditEvent(all, own)]).toEqual([false, false, false]);
    expect(formAccess(all, "encerrado")).toEqual({ creates: [], canManagePlan: false });
    expect(formAccess(all, "aprovado").canManagePlan).toBe(true);
  });

  it("diz a quem pedir só para quem perdeu o “Novo”", () => {
    expect(lockedYearNote(creator, { year: 2027, status: "rascunho" })).toBeNull();
    expect(lockedYearNote(creator, { year: 2027, status: "aprovado" })).toContain("coordenação das Ações");
    expect(lockedYearNote(eventsEditor, { year: 2027, status: "aprovado" })).toBeNull();
    expect(lockedYearNote(viewer("acoes:ver"), { year: 2027, status: "aprovado" })).toBeNull();
    expect(lockedYearNote(all, { year: 2027, status: "encerrado" })).toContain("encerrado");
  });
});

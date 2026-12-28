import { describe, expect, it } from "vitest";
import type { Permission } from "@/lib/permissions";
import { canEditEvent, canEditTask, canMarkTask, permittedSettings, type TaskViewer } from "./access";

const viewer = (...held: Permission[]): TaskViewer => ({ can: (code) => held.includes(code), user: { id: "eu" } });
const item = (mine: boolean, createdBy = "outra", kind = "mes") => ({ mine, createdBy, kind });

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

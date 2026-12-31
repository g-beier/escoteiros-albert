import { describe, expect, it } from "vitest";
import { PERMISSIONS, type Permission } from "@/lib/permissions";
import { findScreens, menuScreens, moduleMenus, type MenuViewer } from "@/lib/navigation";

const viewer = (...list: Permission[]): MenuViewer => ({ can: (permission) => list.includes(permission) });
const everything: MenuViewer = { can: () => true };
const activeIn = (path: string) =>
  moduleMenus(everything, path).flatMap((menu) => [
    ...menu.areas.filter((area) => area.active).map((area) => `${menu.label} › ${area.label}`),
    ...(menu.settings?.active ? [`${menu.label} › Configurações`] : []),
  ]);

describe("moduleMenus", () => {
  it("quem pode tudo vê os quatro módulos, na mesma ordem", () => {
    expect(moduleMenus(everything).map((menu) => menu.label)).toEqual([
      "Ações",
      "Associados",
      "Financeiro",
      "Inventário",
    ]);
  });

  it("quem não pode nada não vê módulo nenhum", () => {
    expect(moduleMenus(viewer())).toEqual([]);
  });

  it("quem só consulta não ganha engrenagem, cadastro nem revisão", () => {
    const [menu, ...others] = moduleMenus(viewer("inventario:ver"));
    expect(others).toEqual([]);
    expect(menu.areas.map((area) => area.label)).toEqual(["Materiais", "Movimentações"]);
    expect([menu.settings, menu.review]).toEqual([undefined, undefined]);
  });

  it("nenhuma permissão sozinha abre um módulo sem ter para onde ir", () => {
    const all = Object.keys(PERMISSIONS) as Permission[];
    expect(all.length).toBeGreaterThan(10);
    for (const permission of all)
      for (const menu of moduleMenus(viewer(permission)))
        expect(menu.areas.length + menu.settingsTabs.length, `${permission}: ${menu.label}`).toBeGreaterThan(0);
  });

  it("Mensalidades só tem abas para quem vê as duas", () => {
    const subs = (...list: Permission[]) =>
      moduleMenus(viewer(...list))[0].areas.find((area) => area.href.includes("mensalidades"))?.subs.length;
    expect(subs("mensalidades:ver")).toBe(0);
    expect(subs("mensalidades:ver", "dividas:ver")).toBe(2);
  });

  it("Extrato é uma tela só, sem abas no Menu", () => {
    const area = moduleMenus(viewer("financeiro:ver-resumo", "extrato:conciliar"))[0].areas.find(
      ({ label }) => label === "Extrato",
    );
    expect(area).toMatchObject({ href: "/financeiro/extrato", subs: [] });
  });

  it.each([
    ["/financeiro", "Financeiro › Resumo"],
    ["/financeiro/extrato/importar", "Financeiro › Extrato"],
    ["/financeiro/lancamentos/abc", "Financeiro › Lançamentos"],
    ["/financeiro/configuracoes/contas", "Financeiro › Configurações"],
    ["/associados", "Associados › Associados"],
    ["/associados/abc/editar", "Associados › Associados"],
    ["/associados/abc/vida-escoteira", "Associados › Vida escoteira"],
    ["/associados/configuracoes/frequencia", "Associados › Configurações"],
    ["/acoes/mes/2026-12", "Ações › Acompanhamento"],
    ["/acoes/abc", "Ações › Ações"],
    ["/acoes/plano-de-grupo/metas", "Ações › Plano de Grupo"],
    ["/acoes/revisar", "Ações › Ações"],
    ["/inventario/materiais/novo", "Inventário › Materiais"],
  ])("%s marca só %s", (path, label) => {
    expect(activeIn(path)).toEqual([label]);
  });

  it("nas telas comuns, nada fica marcado", () => {
    expect(activeIn("/")).toEqual([]);
    expect(activeIn("/espacos")).toEqual([]);
  });
});

describe("findScreens", () => {
  const screens = menuScreens(moduleMenus(everything), []);
  it("ignora acento e maiúsculas, e diz de onde é a tela", () => {
    expect(findScreens(screens, "ORGAOS")).toEqual([
      { href: "/acoes/configuracoes/orgaos", label: "Órgãos", where: "Ações › Configurações" },
    ]);
  });
  it("quem começa pelo texto vem antes, até o limite", () => {
    const found = findScreens(screens, "co", 3);
    expect(found).toHaveLength(3);
    expect(found[0].label).toMatch(/^Co/);
  });
  it("sem texto, nada", () => {
    expect(findScreens(screens, "  ")).toEqual([]);
  });
});

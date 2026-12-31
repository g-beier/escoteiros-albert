import {
  associatesSections,
  canOpenAssociates,
  permittedSettings as associatesSettings,
  SETTINGS_LABELS as ASSOCIATES_SETTINGS,
  type AssociatesSection,
} from "@/lib/associates/access";
import {
  canOpenFinance,
  financeSections,
  permittedSettings as financeSettings,
  SETTINGS_LABELS as FINANCE_SETTINGS,
  type FinanceSection,
} from "@/lib/finance/access";
import { permittedSettings as inventorySettings, SETTINGS_LABELS as INVENTORY_SETTINGS } from "@/lib/inventory/access";
import type { Permission } from "@/lib/permissions";
import { REVIEW_HREF } from "@/lib/quick";
import { permittedSettings as tasksSettings, SETTINGS_LABELS as TASKS_SETTINGS } from "@/lib/tasks/access";

/** Quem vê o menu, pelo que pode (`Member.can`). Puro: cada tela confere de novo o próprio acesso. */
export type MenuViewer = { can: (permission: Permission) => boolean };
export type ModuleKey = "acoes" | "associados" | "financeiro" | "inventario";
export type MenuLink = { href: string; label: string };
export type MenuArea = MenuLink & { active: boolean; subs: MenuLink[] };
export type ModuleMenu = {
  app: ModuleKey;
  label: string;
  areas: MenuArea[];
  /** Configurações, na primeira aba permitida; sem abas, sem engrenagem. */
  settings?: MenuLink & { active: boolean };
  /** Todas as abas permitidas das Configurações (para a busca de telas). */
  settingsTabs: MenuLink[];
  /** Lista do que espera revisão, só para quem revisa; a contagem vem de `/menu/pendencias`. */
  review?: string;
};

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

const tabs = <T extends string>(base: string, list: T[], labels: Record<T, string>): MenuLink[] =>
  list.map((tab) => ({ href: `${base}/${tab}`, label: labels[tab] }));

const settingsLink = (base: string, list: MenuLink[], path: string) =>
  list[0] && { href: list[0].href, label: "Configurações", active: under(path, base) };

function tasksMenu(viewer: MenuViewer, path: string): ModuleMenu | null {
  if (!viewer.can("acoes:ver")) return null;
  const base = "/acoes/configuracoes";
  const settingsTabs = tabs(base, tasksSettings(viewer), TASKS_SETTINGS);
  const screens = ["mes", "calendario", "eventos", "plano-de-grupo"].map((name) => `/acoes/${name}`);
  // o detalhe de uma ação (/acoes/<id>) e a revisão ficam sob "Ações"
  const isList =
    under(path, "/acoes") && ![...screens, base, "/acoes/relatorios"].some((prefix) => under(path, prefix));
  const area = (href: string, label: string, active = under(path, href)): MenuArea => ({
    href,
    label,
    active,
    subs: [],
  });
  return {
    app: "acoes",
    label: "Ações",
    areas: [
      area("/acoes/mes", "Acompanhamento"),
      area("/acoes/lista", "Ações", isList),
      area("/acoes/calendario", "Calendário"),
      area("/acoes/eventos", "Eventos"),
      {
        ...area("/acoes/plano-de-grupo", "Plano de Grupo"),
        subs: [
          { href: "/acoes/plano-de-grupo", label: "Diagnóstico, metas e ações" },
          { href: "/acoes/plano-de-grupo/alteracoes", label: "Alterações" },
          { href: "/acoes/plano-de-grupo/balanco", label: "Balanço" },
        ],
      },
    ],
    settings: settingsLink(base, settingsTabs, path),
    settingsTabs,
    review: viewer.can("acoes:revisar-acoes") ? "/acoes/revisar" : undefined,
  };
}

const ASSOCIATES_SUBS: Partial<Record<AssociatesSection, MenuLink[]>> = {
  frequencia: [
    { href: "/associados/frequencia/jovens", label: "Jovens" },
    { href: "/associados/frequencia/adultos", label: "Adultos" },
  ],
  formacao: [
    { href: "/associados/formacao/adultos", label: "Adultos" },
    { href: "/associados/formacao/rede", label: "Rede de APFs" },
    { href: "/associados/formacao/previsao", label: "Previsão" },
    { href: "/associados/formacao/investimento", label: "Investimento" },
  ],
};

function associatesMenu(viewer: MenuViewer, path: string): ModuleMenu | null {
  if (!canOpenAssociates(viewer)) return null;
  const base = "/associados/configuracoes";
  const settingsTabs = tabs(base, associatesSettings(viewer), ASSOCIATES_SETTINGS);
  // a linha do tempo de cada um (/associados/<id>/vida-escoteira) também é Vida escoteira; o resto é da lista
  const current: AssociatesSection | null = !under(path, "/associados")
    ? null
    : path.endsWith("/vida-escoteira")
      ? "vida-escoteira"
      : under(path, base)
        ? null
        : ((["frequencia", "formacao", "controle"] as const).find((name) => under(path, `/associados/${name}`)) ??
          "lista");
  return {
    app: "associados",
    label: "Associados",
    areas: associatesSections(viewer).map(({ section, label, href }) => ({
      href,
      label,
      active: section === current,
      subs: ASSOCIATES_SUBS[section] ?? [],
    })),
    settings: settingsLink(base, settingsTabs, path),
    settingsTabs,
    review: viewer.can("associados:revisar-cadastro") ? REVIEW_HREF.associados : undefined,
  };
}

function financeSubs({ can }: MenuViewer, section: FinanceSection): MenuLink[] {
  const list = (area: string, names: [string, string][]) =>
    names.map(([name, label]) => ({ href: `/financeiro/${area}/${name}`, label }));
  if (section === "lancamentos" && can("financeiro:ver-lancamentos"))
    return list("lancamentos", [
      ["movimentacoes", "Movimentações"],
      ["detalhamento", "Detalhamento"],
      ["realizado", "Realizado"],
    ]);
  if (section === "mensalidades" && can("mensalidades:ver") && can("dividas:ver"))
    return list("mensalidades", [
      ["controle", "Controle"],
      ["devedores", "Devedores"],
    ]);
  return [];
}

function financeMenu(viewer: MenuViewer, path: string): ModuleMenu | null {
  if (!canOpenFinance(viewer)) return null;
  const base = "/financeiro/configuracoes";
  const settingsTabs = tabs(base, financeSettings(viewer), FINANCE_SETTINGS);
  return {
    app: "financeiro",
    label: "Financeiro",
    areas: financeSections(viewer).map(({ section, label, href }) => ({
      href,
      label,
      active: section === "resumo" ? path === "/financeiro" : under(path, `/financeiro/${section}`),
      subs: financeSubs(viewer, section),
    })),
    settings: settingsLink(base, settingsTabs, path),
    settingsTabs,
    review:
      viewer.can("financeiro:revisar-lancamentos") && viewer.can("financeiro:ver-lancamentos")
        ? REVIEW_HREF.financeiro
        : undefined,
  };
}

function inventoryMenu(viewer: MenuViewer, path: string): ModuleMenu | null {
  if (!viewer.can("inventario:ver")) return null;
  const base = "/inventario/configuracoes";
  const settingsTabs = tabs(base, inventorySettings(viewer), INVENTORY_SETTINGS);
  const area = (href: string, label: string): MenuArea => ({ href, label, active: under(path, href), subs: [] });
  return {
    app: "inventario",
    label: "Inventário",
    areas: [area("/inventario/materiais", "Materiais"), area("/inventario/movimentacoes", "Movimentações")],
    settings: settingsLink(base, settingsTabs, path),
    settingsTabs,
    review: viewer.can("inventario:revisar-movimentacoes") ? REVIEW_HREF.inventario : undefined,
  };
}

/** Módulos que a pessoa abre, sempre na mesma ordem, com as áreas e abas permitidas; `path` marca a atual. */
export const moduleMenus = (viewer: MenuViewer, path = ""): ModuleMenu[] =>
  [
    tasksMenu(viewer, path),
    associatesMenu(viewer, path),
    financeMenu(viewer, path),
    inventoryMenu(viewer, path),
  ].filter((menu) => menu !== null);

/** Telas de todos os módulos: não são das Ações, embora o código delas esteja lá (docs/acoes/modelo.md). */
export const COMMON_SCREENS: MenuLink[] = [
  { href: "/espacos", label: "Reserva de espaços" },
  { href: "/presenca", label: "Previsão de presença" },
];

export type ScreenLink = MenuLink & { where: string };

/** Tudo o que o menu abre, numa lista só, para a busca ("Telas"). */
export function menuScreens(menus: ModuleMenu[], common: MenuLink[]): ScreenLink[] {
  return [
    ...menus.flatMap((menu) => [
      ...menu.areas.flatMap((area) => [
        { href: area.href, label: area.label, where: menu.label },
        ...area.subs.map((sub) => ({ ...sub, where: `${menu.label} › ${area.label}` })),
      ]),
      ...menu.settingsTabs.map((tab) => ({ ...tab, where: `${menu.label} › Configurações` })),
    ]),
    ...common.map((link) => ({ ...link, where: "Gestão" })),
  ];
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Telas cujo nome tem o texto digitado, sem acento nem maiúsculas; quem começa por ele vem antes. */
export function findScreens(screens: ScreenLink[], query: string, limit = 5): ScreenLink[] {
  const text = plain(query);
  if (!text) return [];
  const found = screens.filter((screen) => plain(screen.label).includes(text));
  const starts = (screen: ScreenLink) => plain(screen.label).startsWith(text);
  return [...found.filter(starts), ...found.filter((screen) => !starts(screen))].slice(0, limit);
}

import { Link } from "@geas/ui/components/link";
import logo from "./assets/logo.svg";
import type { ReactNode } from "react";
import { IconBolt, IconSettings } from "@tabler/icons-react";
import { cn } from "./lib/utils";
import { AppNavMenu } from "./components/app-nav-menu";
import { SectionTabsMenu } from "./components/section-tabs-menu";
import { ModuleSwitcher } from "./components/module-switcher";
import { displayCase } from "@geas/ui/lib/text";

/** Módulo atual; "gestao" = telas comuns (Início, Usuários), sem módulo. */
export type GeasApp = "gestao" | "financeiro" | "inventario" | "associados" | "acoes";
type GeasModule = Exclude<GeasApp, "gestao">;

type AppBrandProps = {
  current: GeasApp;
  /** Início do módulo atual (o rótulo leva para lá). */
  currentHref?: string;
  /** Destino do logo: o Início geral. */
  homeHref?: string;
  /** Início de cada módulo; sem o link, o módulo não aparece no seletor (pessoa sem acesso a ele). */
  financeiroHref?: string;
  inventarioHref?: string;
  associadosHref?: string;
  acoesHref?: string;
};

const APPS: Record<GeasApp, { label: string }> = {
  gestao: { label: "Gestão" },
  financeiro: { label: "Financeiro" },
  inventario: { label: "Inventário" },
  associados: { label: "Associados" },
  acoes: { label: "Ações" },
};

/** Ordem dos módulos no seletor (sempre a mesma, para a mão aprender onde fica cada um). */
const MODULES: GeasModule[] = ["acoes", "associados", "financeiro", "inventario"];

/**
 * Identidade comum e seletor de módulo: o logo leva ao Início; o nome do módulo é um botão com menu (Início e os
 * módulos que a pessoa vê, ModuleSwitcher). Sem módulos (login), o nome fica só como texto.
 */
export function AppBrand({
  current,
  currentHref = "/",
  homeHref = "/",
  financeiroHref,
  inventarioHref,
  associadosHref,
  acoesHref,
}: AppBrandProps) {
  const hrefs: Record<GeasModule, string | undefined> = {
    financeiro: financeiroHref,
    inventario: inventarioHref,
    associados: associadosHref,
    acoes: acoesHref,
  };
  const available = MODULES.filter((app) => hrefs[app] !== undefined);

  return (
    <div className="geas-brand">
      <Link href={homeHref} className="geas-brand__logo" aria-label="Grupo Escoteiro Albert Schweitzer — Início">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo.src} alt="Grupo Escoteiro Albert Schweitzer" width="210" height="60" />
      </Link>
      {available.length > 0 ? (
        <ModuleSwitcher
          label={APPS[current].label}
          options={[
            { app: "gestao", label: "Início", href: homeHref, current: current === "gestao" },
            ...available.map((app) => ({
              app,
              label: APPS[app].label,
              href: hrefs[app] ?? currentHref,
              current: app === current,
            })),
          ]}
        />
      ) : (
        <div className="geas-brand__apps">
          <span className="geas-brand__static">{APPS[current].label}</span>
        </div>
      )}
    </div>
  );
}

export type AppNavItem = { href: string; label: string; active: boolean };

/**
 * Cabeçalho dos apps, na mesma ordem em todos: marca (logo + seletor de módulo), áreas do módulo com Configurações
 * (engrenagem) no fim, Registro rápido (botão com nome; só o ícone no celular) e conta.
 * Abaixo de 1024px, as áreas e Configurações vão para o botão de menu (AppNavMenu); o Registro rápido fica à vista.
 */
export function AppHeader({
  brand,
  navigation,
  settings,
  quick,
  account,
}: {
  brand: ReactNode;
  navigation: AppNavItem[];
  /** Configurações do módulo (para quem as mantém). */
  settings?: AppNavItem;
  /** Registro rápido (para quem registra em algum módulo). */
  quick?: AppNavItem;
  account: ReactNode;
}) {
  const hasNav = navigation.length > 0 || settings !== undefined;
  return (
    <header className="geas-header">
      <a href="#conteudo" className="geas-skip-link">
        Pular para o conteúdo
      </a>
      {brand}
      {hasNav && (
        <nav className="geas-header__nav" aria-label="Navegação principal">
          {navigation.map((item) => (
            <Link key={item.href} href={item.href} aria-current={item.active ? "page" : undefined}>
              {item.label}
            </Link>
          ))}
          {settings && (
            <Link
              href={settings.href}
              className="geas-header__utility"
              aria-label={settings.label}
              title={settings.label}
              aria-current={settings.active ? "page" : undefined}
            >
              <IconSettings size={18} aria-hidden />
            </Link>
          )}
        </nav>
      )}
      <div className="geas-header__end">
        {quick && (
          <Link
            href={quick.href}
            className="geas-header__quick"
            aria-current={quick.active ? "page" : undefined}
            title={quick.label}
          >
            <IconBolt size={16} aria-hidden />
            <span>{quick.label}</span>
          </Link>
        )}
        {account}
        {hasNav && (
          <AppNavMenu
            items={navigation}
            utilities={settings ? [{ href: settings.href, label: settings.label, active: settings.active }] : []}
          />
        )}
      </div>
    </header>
  );
}

export function userInitials(email: string) {
  const parts = (email.split("@")[0] ?? "").split(/[._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

export type AdminLink = { href: string; label: string; active?: boolean };

/**
 * Menu da conta: e-mail, o grupo "Ajuda" (para todos, como os Procedimentos), o grupo "Administração" (telas
 * comuns a todos os módulos, como Usuários e Importar; só os links que a pessoa pode abrir) e Sair. Fica destacado
 * quando a tela atual é uma desses grupos.
 */
export function UserMenu({
  email,
  logoutAction,
  adminLinks = [],
  helpLinks = [],
}: {
  email: string;
  logoutAction: () => Promise<void>;
  adminLinks?: AdminLink[];
  helpLinks?: AdminLink[];
}) {
  const active = [...helpLinks, ...adminLinks].some((link) => link.active);
  return (
    <details className="geas-user-menu" data-active={active || undefined}>
      <summary aria-label={`${userInitials(email)}: conta de ${email}`} title={email}>
        <span>{userInitials(email)}</span>
      </summary>
      <div className="geas-user-menu__content">
        <div className="geas-user-menu__identity">
          <strong>{email}</strong>
        </div>
        <MenuGroup id="geas-user-menu-help" heading="Ajuda" links={helpLinks} />
        <MenuGroup id="geas-user-menu-admin" heading="Administração" links={adminLinks} />
        <form action={logoutAction}>
          <button type="submit">Sair</button>
        </form>
      </div>
    </details>
  );
}

function MenuGroup({ id, heading, links }: { id: string; heading: string; links: AdminLink[] }) {
  if (links.length === 0) return null;
  return (
    <div role="group" aria-labelledby={id} className="geas-user-menu__group">
      <span id={id} className="geas-user-menu__heading">
        {heading}
      </span>
      {links.map((link) => (
        <Link key={link.href} href={link.href} aria-current={link.active ? "page" : undefined}>
          {link.label}
        </Link>
      ))}
    </div>
  );
}

export type Crumb = { label: ReactNode; href?: string; render?: ReactNode };

/** Breadcrumbs no mesmo padrão: nomes cadastrados em maiúsculas aparecem capitalizados (`displayCase`). */
const crumbLabel = (label: ReactNode) => (typeof label === "string" ? displayCase(label) : label);

export function PageHeader({
  title,
  description,
  crumbs,
  hideTitle,
  tabs,
  actions,
  notices,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  crumbs?: Crumb[];
  hideTitle?: boolean;
  tabs?: ReactNode;
  /** Ações, à direita do título: secundárias (contorno) primeiro, no máximo uma principal (roxa) por último. */
  actions?: ReactNode;
  /** Avisos de pendência (AttentionLink), numa linha abaixo do título; nunca misturados às ações. */
  notices?: ReactNode;
  children?: ReactNode;
}) {
  const path: Crumb[] = crumbs?.length ? [{ label: "Início", href: "/" }, ...crumbs] : [];
  return (
    <div className="geas-page-header">
      {path.length > 0 && (
        <nav className="geas-breadcrumbs" aria-label="Caminho">
          <ol>
            {path.map((crumb, index) => (
              <li key={index}>
                {index > 0 && <span aria-hidden>›</span>}
                {crumb.render ? (
                  crumb.render
                ) : crumb.href ? (
                  <Link href={crumb.href}>{crumbLabel(crumb.label)}</Link>
                ) : (
                  <strong aria-current="page">{crumbLabel(crumb.label)}</strong>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="geas-page-header__row">
        <h1 className={hideTitle ? "geas-sr-only" : undefined} data-copy>
          {title}
        </h1>
        {tabs}
        {actions && <div className="geas-page-header__actions">{actions}</div>}
      </div>
      {notices && (
        <div className="geas-page-header__notices" role="group" aria-label="Avisos">
          {notices}
        </div>
      )}
      {description && <p>{description}</p>}
      {children}
    </div>
  );
}

/**
 * Larguras do corpo (iguais em todas as abas de uma área, para não haver saltos):
 * `full` para listas, tabelas e matrizes (Lançamentos, Materiais, Associados, Mensalidades, Controle);
 * `narrow` (até 72rem) para formulários, perfis e configurações;
 * `compact` (até 42rem) para o registro rápido, pensado para o celular: no desktop fica numa coluna de leitura.
 */
export type PageWidth = "full" | "narrow" | "compact";
export function PageBody({
  width = "full",
  className,
  ...props
}: React.ComponentProps<"main"> & { width?: PageWidth }) {
  return <main id="conteudo" tabIndex={-1} className={cn("geas-page", `geas-page--${width}`, className)} {...props} />;
}

export type Tab = { href: string; label: string; active: boolean };

/** Abas de uma área, ao lado do título (Extrato: Conciliar/Importar; Configurações: Contas, Rubricas…).
 * Em telas pequenas, viram um botão com menu (SectionTabsMenu) em vez da linha de botões. */
export function SectionTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  return (
    <>
      <nav aria-label={label} className="hidden w-fit flex-wrap rounded-full bg-secondary p-0.5 sm:inline-flex">
        {tabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-semibold no-underline transition-colors",
              tab.active ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <SectionTabsMenu tabs={tabs} label={label} className="sm:hidden" />
    </>
  );
}

import { Link } from "@geas/ui/components/link";
import logo from "./assets/logo.svg";
import type { ReactNode } from "react";
import { IconBolt, IconSettings } from "@tabler/icons-react";
import { cn } from "./lib/utils";
import { SectionTabsMenu } from "./components/section-tabs-menu";

export { UserMenu, type AdminLink } from "./components/user-menu";
import { displayCase } from "@geas/ui/lib/text";

/** Módulo atual; "gestao" = telas comuns (Início, Usuários), sem módulo. */
export type GeasApp = "gestao" | "financeiro" | "inventario" | "associados" | "acoes";

/** Logo do grupo, que leva ao Início. */
export function AppBrand({ homeHref = "/" }: { homeHref?: string }) {
  return (
    <Link href={homeHref} className="geas-brand__logo" aria-label="Grupo Escoteiro Albert Schweitzer — Início">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo.src} alt="Grupo Escoteiro Albert Schweitzer" width="210" height="60" />
    </Link>
  );
}

export type AppNavItem = { href: string; label: string; active: boolean };

/**
 * Cabeçalho dos apps, na mesma ordem em todos: logo, Menu (todos os módulos, AppMenu), busca, Registro rápido e conta.
 * Dentro de um módulo, uma segunda linha traz as áreas dele, com Configurações no fim. Abaixo de 1024px a segunda
 * linha e a conta ficam dentro do Menu, que vai para a ponta direita, e a barra mostra o nome do módulo (`title`).
 */
export function AppHeader({
  title,
  menu,
  search,
  navigation = [],
  settings,
  quick,
  notices,
  account,
}: {
  /** Nome do módulo, à vista só no celular. */
  title?: string;
  menu?: ReactNode;
  search?: ReactNode;
  navigation?: AppNavItem[];
  /** Configurações do módulo (para quem as mantém). */
  settings?: AppNavItem;
  /** Registro rápido (para quem registra em algum módulo). */
  quick?: AppNavItem;
  /** Sininho, ao lado da conta (no celular, do Menu). */
  notices?: ReactNode;
  account?: ReactNode;
}) {
  const hasNav = navigation.length > 0 || settings !== undefined;
  return (
    <header className="geas-header">
      <a href="#conteudo" className="geas-skip-link">
        Pular para o conteúdo
      </a>
      <div className="geas-header__bar">
        <AppBrand />
        {menu}
        {title && <span className="geas-header__title">{title}</span>}
        <div className="geas-header__end">
          {search}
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
          {notices}
          {account}
        </div>
      </div>
      {hasNav && (
        <nav className="geas-header__nav" aria-label="Navegação principal">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              data-label={item.label}
              aria-current={item.active ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
          {settings && (
            <Link
              href={settings.href}
              className="geas-header__settings"
              aria-current={settings.active ? "page" : undefined}
            >
              <IconSettings size={16} aria-hidden />
              {settings.label}
            </Link>
          )}
        </nav>
      )}
    </header>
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
              "touch-target rounded-full px-3 py-1 text-xs font-semibold no-underline transition-colors",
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

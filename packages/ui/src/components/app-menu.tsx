"use client";

import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { IconChevronDown, IconMenu2, IconSettings, IconX } from "@tabler/icons-react";
import { HeaderPanel } from "@geas/ui/components/header-panel";
import { Link } from "@geas/ui/components/link";

type MenuLink = { href: string; label: string };
export type AppMenuModule = {
  app: string;
  label: string;
  areas: (MenuLink & { active: boolean; subs: MenuLink[] })[];
  settings?: MenuLink & { active: boolean };
  /** Lista do que espera revisão; o link só aparece com a contagem (`pendingUrl`) acima de zero. */
  review?: string;
};

/**
 * Menu do app: todos os módulos da pessoa num painel só, um por coluna, com as áreas, Configurações (engrenagem),
 * e o que há para revisar. Abaixo de 1024px, cada módulo é uma seção que abre e fecha (a do módulo atual já
 * vem aberta), com as abas de cada área, e o rodapé traz também os links da conta (`account`).
 */
export function AppMenu({
  modules,
  current,
  common,
  account,
  pendingUrl,
}: {
  modules: AppMenuModule[];
  /** Módulo da tela atual, aberto no celular. */
  current?: string;
  /** Telas comuns a todos os módulos, no rodapé do painel. */
  common: MenuLink[];
  account?: ReactNode;
  /** GET que responde `{ [app]: quantos para revisar }`; pedido a cada abertura. */
  pendingUrl?: string;
}) {
  const [pending, setPending] = useState<Record<string, number>>({});
  const load = async () => {
    if (!pendingUrl || !modules.some((module) => module.review)) return;
    try {
      const response = await fetch(pendingUrl);
      if (response.ok && !response.redirected) setPending((await response.json()) as Record<string, number>);
    } catch {
      // sem conexão: o menu continua sem as contagens
    }
  };
  return (
    <HeaderPanel
      className="geas-menu"
      buttonClassName="geas-menu__button"
      label="Menu"
      onOpen={() => void load()}
      button={(open) => (
        <>
          {open ? <IconX size={20} aria-hidden /> : <IconMenu2 size={20} aria-hidden />}
          <span>Menu</span>
        </>
      )}
    >
      {(close) => (
        <Panel modules={modules} current={current} common={common} account={account} pending={pending} close={close} />
      )}
    </HeaderPanel>
  );
}

function Panel({
  modules,
  current,
  common,
  account,
  pending,
  close,
}: {
  modules: AppMenuModule[];
  current?: string;
  common: MenuLink[];
  account?: ReactNode;
  pending: Record<string, number>;
  close: () => void;
}) {
  const pathname = usePathname();
  const here = (href: string) => (pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined);
  const [expanded, setExpanded] = useState(current ?? (modules.length === 1 ? modules[0].app : null));
  return (
    <>
      <nav aria-label="Menu" className="geas-menu__modules">
        {modules.map((module) => {
          const count = module.review ? (pending[module.app] ?? 0) : 0;
          const open = expanded === module.app;
          return (
            <section key={module.app} className="geas-menu__module" data-open={open || undefined}>
              <div className="geas-menu__head">
                <h2>{module.label}</h2>
                <button
                  type="button"
                  className="geas-menu__toggle"
                  aria-expanded={open}
                  onClick={() => setExpanded(open ? null : module.app)}
                >
                  <span>{module.label}</span>
                  <IconChevronDown size={18} aria-hidden />
                </button>
                {module.settings && (
                  <Link
                    href={module.settings.href}
                    className="geas-menu__settings"
                    aria-label={`Configurações de ${module.label}`}
                    title={`Configurações de ${module.label}`}
                    aria-current={module.settings.active ? "page" : undefined}
                    onClick={close}
                  >
                    <IconSettings size={18} aria-hidden />
                  </Link>
                )}
              </div>
              <div className="geas-menu__body">
                {module.areas.map((area) => (
                  <div key={area.href}>
                    <Link
                      href={area.href}
                      className="geas-menu__link"
                      aria-current={area.active ? "page" : undefined}
                      onClick={close}
                    >
                      {area.label}
                    </Link>
                    {area.subs.length > 0 && (
                      <div className="geas-menu__subs">
                        {area.subs.map((sub) => (
                          <Link key={sub.href} href={sub.href} aria-current={here(sub.href)} onClick={close}>
                            {sub.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                {module.review && count > 0 && (
                  <div className="geas-menu__foot">
                    <Link href={module.review} className="geas-menu__review" onClick={close}>
                      <span className="num">{count}</span> para revisar
                    </Link>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </nav>
      <div className="geas-menu__common">
        <nav aria-label="Telas comuns">
          {common.map((link) => (
            <Link key={link.href} href={link.href} aria-current={here(link.href)} onClick={close}>
              {link.label}
            </Link>
          ))}
        </nav>
        {account && <div className="geas-menu__account">{account}</div>}
      </div>
    </>
  );
}

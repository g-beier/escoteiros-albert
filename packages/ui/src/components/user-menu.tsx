"use client";

import { useId } from "react";
import { HeaderPanel } from "@geas/ui/components/header-panel";
import { Link } from "@geas/ui/components/link";

export type AdminLink = { href: string; label: string; active?: boolean };

function initials(email: string) {
  const parts = (email.split("@")[0] ?? "").split(/[._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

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
    <HeaderPanel
      floating
      className="geas-user-menu"
      buttonClassName={active ? "geas-user-menu__button geas-user-menu__button--active" : "geas-user-menu__button"}
      panelClassName="geas-user-menu__content"
      label={`${initials(email)}: conta de ${email}`}
      title={email}
      button={() => <span>{initials(email)}</span>}
    >
      {(close) => (
        <>
          <p className="geas-user-menu__identity">{email}</p>
          <MenuGroup heading="Ajuda" links={helpLinks} close={close} />
          <MenuGroup heading="Administração" links={adminLinks} close={close} />
          <form action={logoutAction}>
            <button type="submit">Sair</button>
          </form>
        </>
      )}
    </HeaderPanel>
  );
}

function MenuGroup({ heading, links, close }: { heading: string; links: AdminLink[]; close: () => void }) {
  const id = useId();
  if (links.length === 0) return null;
  return (
    <div role="group" aria-labelledby={id} className="geas-user-menu__group">
      <span id={id} className="geas-user-menu__heading">
        {heading}
      </span>
      {links.map((link) => (
        <Link key={link.href} href={link.href} aria-current={link.active ? "page" : undefined} onClick={close}>
          {link.label}
        </Link>
      ))}
    </div>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  IconCalendarEvent,
  IconLayoutGrid,
  IconListCheck,
  IconPackage,
  IconUsers,
  IconWallet,
} from "@tabler/icons-react";
import { Link } from "@geas/ui/components/link";
import type { HelpSection } from "@/lib/pops";

const sectionIcons = {
  procedimentos: IconListCheck,
  geral: IconLayoutGrid,
  financeiro: IconWallet,
  inventario: IconPackage,
  associados: IconUsers,
  acoes: IconCalendarEvent,
};

type Section = {
  id: HelpSection;
  title: string;
  items: { href: string; title: string }[];
};

export function WikiNavigation({ sections }: { sections: Section[] }) {
  const pathname = usePathname();
  const rail = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scrollport = rail.current;
    const current = scrollport?.querySelector('[aria-current="page"]');
    if (!scrollport?.clientHeight || !current) return;

    const viewport = scrollport.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.bottom > viewport.bottom || item.top < viewport.top) {
      scrollport.scrollTop += item.top - viewport.top - scrollport.clientHeight / 2;
    }
  }, [pathname]);

  if (sections.length === 0) return null;

  const links = (
    <nav aria-label="Navegação da Ajuda" className="grid gap-4">
      {sections.map((section) => {
        const SectionIcon = sectionIcons[section.id];
        return (
          <div key={section.id}>
            <h2 className="geas-wiki-label mb-1 flex items-center gap-2 px-2">
              <SectionIcon size={15} className="shrink-0 text-primary" aria-hidden />
              {section.title}
            </h2>
            <ul className="m-0 list-none space-y-0.5 p-0">
              {section.items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={pathname === item.href ? "page" : undefined}
                    className="geas-wiki-link"
                  >
                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="geas-wiki-navigation min-w-0 lg:border-r lg:bg-muted/30">
      <div ref={rail} className="geas-wiki-rail hidden px-3 py-5 lg:block">
        {links}
      </div>
      <details key={pathname} className="mt-4 rounded-lg border lg:hidden">
        <summary className="cursor-pointer rounded-lg px-3 py-2.5 text-sm font-medium">Navegar na Ajuda</summary>
        <div className="max-h-[48dvh] overflow-y-auto border-t p-3">{links}</div>
      </details>
    </div>
  );
}

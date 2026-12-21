import type { ReactNode } from "react";
import { cn } from "@geas/ui/lib/utils";
import { WikiNavigation } from "@/components/wiki/wiki-navigation";
import { helpArticlePath } from "@/lib/ajuda";
import { listHelpSections } from "@/lib/server/pops";

export default async function HelpArticlesLayout({ children }: { children: ReactNode }) {
  const sections = await listHelpSections();

  return (
    <div
      className={cn(
        "geas-wiki-columns w-full px-4 sm:px-6 lg:px-0",
        sections.length > 0 && "lg:grid lg:grid-cols-[clamp(12rem,17vw,16rem)_minmax(0,1fr)]",
      )}
    >
      <WikiNavigation
        sections={sections.map(({ id, title, items }) => ({
          id,
          title,
          items: items.map(({ slug, code, title }) => ({
            href: helpArticlePath(id, slug),
            title: code ? `${code} · ${title}` : title,
          })),
        }))}
      />
      {children}
    </div>
  );
}

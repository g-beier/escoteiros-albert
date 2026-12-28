import type { ComponentProps, ReactNode } from "react";
import { PageHeader, SectionTabs } from "@geas/ui";
import { titleCasePt, upperCaseName } from "@geas/ui/lib/text";
import { LastListLink } from "@/components/shell/last-list";

type View = "ficha" | "vida-escoteira" | "editar";

export function AssociatePageHeader({
  associate,
  view,
  lifeTab = true,
  ...props
}: Omit<ComponentProps<typeof PageHeader>, "title" | "crumbs" | "tabs"> & {
  associate: { id: string; name: string };
  view: View;
  /** Falso sem a ficha: a vida escoteira também não abre. */
  lifeTab?: boolean;
}) {
  const href = `/associados/${associate.id}`;
  const name = titleCasePt(associate.name);
  const title = view === "editar" ? "Editar cadastro" : upperCaseName(associate.name);
  const crumbs = [
    { label: "Associados", render: <LastListLink scope="associados">Associados</LastListLink> },
    { label: name, href: view === "ficha" ? undefined : href },
    ...(view === "ficha" ? [] : [{ label: view === "editar" ? "Editar" : "Vida escoteira" }]),
  ];

  return (
    <PageHeader
      {...props}
      title={title}
      crumbs={crumbs}
      description={view === "editar" ? upperCaseName(associate.name) : props.description}
      tabs={
        view !== "editar" &&
        lifeTab && (
          <SectionTabs
            label="Páginas do associado"
            tabs={[
              { label: "Ficha", href, active: view === "ficha" },
              { label: "Vida escoteira", href: `${href}/vida-escoteira`, active: view === "vida-escoteira" },
            ]}
          />
        )
      }
    />
  );
}

export function AssociateFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-0.5">
      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="m-0 wrap-anywhere">{children}</dd>
    </div>
  );
}

import { PageBody, PageHeader } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { GestaoHeader } from "@/components/shell/gestao-header";
import type { Member } from "@/lib/server/session";
import type { PermissionPreset } from "@/lib/server/users";
import { PresetForm } from "./preset-form";

/** Tela de um modelo, novo ou existente. */
export function PresetPage({ member, preset }: { member: Member; preset?: PermissionPreset }) {
  const title = preset?.name ?? "Novo modelo";
  return (
    <div className="shell">
      <GestaoHeader current="/usuarios" member={member} />
      <PageBody>
        <PageHeader
          title={title}
          crumbs={[
            { label: "Administração" },
            { label: "Usuários", href: "/usuarios" },
            { label: "Modelos", href: "/usuarios/modelos" },
            { label: title },
          ]}
          description={
            preset
              ? "O que mudar aqui vale para os próximos preenchimentos. Quem já foi preenchido com este modelo não muda."
              : "Marque o que este modelo dá. Marcar uma permissão marca também as que ela exige."
          }
          actions={
            <Link
              href="/ajuda/geral/o-que-cada-permissao-permite"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              O que cada uma permite
            </Link>
          }
        />
        <PresetForm preset={preset} />
      </PageBody>
    </div>
  );
}

import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { listPresets } from "@/lib/server/users";
import { pageSession } from "@/lib/server/session";
import { PermissionsSummary } from "../permissions-summary";
import { UsersTabs } from "../users-tabs";
import { DeletePresetButton } from "./delete-preset";

export const metadata = { title: "Modelos de permissão" };

/** Modelos de permissões do grupo: listas prontas para preencher a de uma pessoa. */
export default async function PresetsPage() {
  const { member } = await pageSession();
  if (!member?.can("usuarios:gerenciar")) notFound();
  const presets = await listPresets(member.db, member.groupId);
  const create = (
    <Link href="/usuarios/modelos/novo" className={buttonVariants({ size: "sm" })}>
      Novo modelo
    </Link>
  );

  return (
    <div className="shell">
      <GestaoHeader current="/usuarios" member={member} />
      <PageBody>
        <PageHeader
          title="Usuários"
          tabs={<UsersTabs current="modelos" />}
          crumbs={[{ label: "Administração" }, { label: "Usuários", href: "/usuarios" }, { label: "Modelos" }]}
          description="Um modelo preenche a lista de permissões de uma pessoa. Mudar ou excluir um modelo não muda quem já foi preenchido com ele."
        />
        <SectionCard>
          <SectionHeader title="Modelos de permissões">
            <SectionCount>
              {presets.length} {presets.length === 1 ? "modelo" : "modelos"}
            </SectionCount>
            {presets.length > 0 && create}
          </SectionHeader>
          {presets.length === 0 ? (
            <EmptyState
              art="start"
              title="Nenhum modelo."
              description="Crie um para cada função que se repete no Grupo, como tesouraria ou chefe de seção."
              action={create}
            />
          ) : (
            <ul className="m-0 list-none p-0">
              {presets.map((preset) => (
                <li
                  key={preset.id}
                  className="flex items-start justify-between gap-4 border-b px-4 py-3 last:border-b-0"
                >
                  <div className="grid gap-0.5">
                    <Link href={`/usuarios/modelos/${preset.id}`} className="w-fit font-semibold">
                      {preset.name}
                    </Link>
                    {preset.description && <p className="m-0 text-sm">{preset.description}</p>}
                    <PermissionsSummary codes={preset.permissions} />
                  </div>
                  <DeletePresetButton id={preset.id} name={preset.name} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </PageBody>
    </div>
  );
}

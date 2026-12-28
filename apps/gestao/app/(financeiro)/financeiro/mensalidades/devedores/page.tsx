import { notFound } from "next/navigation";
import { canCreateDebts, canReceiveDebts } from "@/lib/finance/access";
import { upperCaseName } from "@geas/ui/lib/text";
import { AppHeader } from "@/components/finance/app-header";
import { DebtsManager } from "@/components/finance/debts/debts-manager";
import { FeeTabs, feeCrumbs, PageBody, PageHeader } from "@/components/finance/nav/page-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { fetchDebts } from "@/lib/server/finance/debts";
import { listForPicker } from "@/lib/server/finance/associates";
import { entryCatalogs } from "@/lib/server/finance/registry";
import { categoryLabel, sortCategories } from "@/lib/finance/categories";
import { categorySellsItems } from "@/lib/finance/sales";
import { registrationDraft } from "@/lib/finance/registration";
import { fetchRegistrationSettings } from "@/lib/server/finance/registration";
import { todayISO } from "@/lib/associates/model";
import { personColors } from "@/lib/associates/reports";
import * as functionsData from "@/lib/server/associates/functions";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Devedores · GEAS Financeiro" };

export default async function DebtsPage({ searchParams }: { searchParams: Promise<{ registro?: string }> }) {
  const { registro } = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("dividas:ver")) notFound();
  const seesNames = member.can("dividas:ver-nomes");
  const [{ debts, error }, associates, catalogs, functions] = await Promise.all([
    fetchDebts(member.db, member.groupId),
    // quem não vê quem deve não recebe a lista de associados
    seesNames ? listForPicker(member.db, member.groupId) : Promise.resolve([]),
    seesNames ? entryCatalogs(member.db, member.groupId) : Promise.resolve(null),
    // só para a cor dos adultos: sem acesso ao Associados, eles ficam sem barra
    seesNames && member.can("associados:ver-lista") ? functionsData.list(member.db, member.groupId) : [],
  ]);
  const colorOf = personColors(functions, todayISO());
  const debtors = new Set(debts.map((d) => d.associateId));
  const colors = Object.fromEntries(associates.filter((a) => debtors.has(a.id)).map((a) => [a.id, colorOf(a)]));
  // Rubricas de receita (023): toda dívida diz do que é (mensalidade, lojinha, atividade…).
  const byId = new Map((catalogs?.categories ?? []).map((c) => [c.id, c]));
  const categories = sortCategories(
    (catalogs?.categories ?? []).filter((c) => c.kind === "receita" && c.active && c.parent_id),
  ).map((c) => ({ value: c.id, label: categoryLabel(c, byId) }));
  const sellIds = (catalogs?.categories ?? [])
    .filter((c) => categorySellsItems(c.id, catalogs!.categories))
    .map((c) => c.id);

  const registration =
    registro && associates.some((a) => a.id === registro && a.active) && catalogs
      ? registrationDraft(
          registro,
          "entrada",
          await fetchRegistrationSettings(member.db, member.groupId),
          catalogs.categories,
        )
      : undefined;

  return (
    <div className="shell">
      <AppHeader member={member} current="/financeiro/mensalidades/devedores" />
      <PageBody>
        <PageHeader
          title="Mensalidades"
          tabs={<FeeTabs current="devedores" member={member} />}
          crumbs={feeCrumbs("devedores")}
          description={
            seesNames
              ? "A conta a receber de cada associado: tudo o que ele deve, linha a linha, cada uma na sua rubrica (mensalidade, lojinha, atividades…). Pagamentos parciais abatem as linhas pelos rateios ligados a elas (use “Receber…”). Quem não pode ver quem deve vê os valores, mas não os nomes."
              : "Dívidas em aberto do grupo. Você pode ver os valores, mas não os nomes dos associados."
          }
        />
        {error && (
          <p role="alert" className="m-0 rounded-lg bg-destructive/10 px-3 py-2 text-destructive">
            Não foi possível carregar as dívidas: {error}
          </p>
        )}
        <DebtsManager
          key={registration?.associateId}
          registration={registration}
          debts={debts}
          colors={colors}
          canEdit={member.can("dividas:editar")}
          canCreate={canCreateDebts(member)}
          canReceive={canReceiveDebts(member)}
          categories={categories}
          sellIds={sellIds}
          saleLots={catalogs?.saleLots ?? []}
          associates={associates.map((a) => ({
            value: a.id,
            label: a.section ? `${upperCaseName(a.name)} (${a.section})` : upperCaseName(a.name),
            active: a.active,
          }))}
        />
      </PageBody>
    </div>
  );
}

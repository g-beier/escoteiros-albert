import { permittedSettings } from "@/lib/finance/access";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageMember } from "@/lib/server/session";
import { AppHeader } from "@/components/finance/app-header";
import { BillingSettingsForm } from "@/components/finance/fees/fee-settings-form";
import { fetchRegistrationSettings } from "@/lib/server/finance/registration";
import { fetchFeePrices, fetchFeeSettings } from "@/lib/server/finance/fees";
import { currentYear } from "@/lib/finance/filters";
import { PageBody, PageHeader, settingsCrumbs, SettingsTabs } from "@/components/finance/nav/page-header";
import { AccountsManager } from "@/components/finance/accounts-manager";
import { PaymentMethodsManager } from "@/components/finance/payment-methods-manager";
import { CategoriesManager } from "@/components/finance/categories-manager";
import type { SavedCategory } from "@/lib/finance/category-draft";
import { ProfilesManager, type ProfileItem } from "@/components/finance/import/profiles-manager";
import { profileAccountUses, profileSettingsSummary } from "@/lib/finance/import-flow";
import { fetchImportProfiles } from "@/lib/server/finance/statements";
import { sortCategories } from "@/lib/finance/categories";
import * as registry from "@/lib/server/finance/registry";
import * as receipts from "@/lib/server/finance/receipts";
import { InvoiceGroupSettings } from "@/components/finance/receipts/invoice-group-settings";
import { invoiceGroupSettings } from "@/lib/server/finance/revenue-invoices";
import { FinancePublicationForm } from "@/components/finance/publication-form";
import * as site from "@/lib/server/site";
import { ReceiptSettingsForm } from "@/components/finance/receipts/receipt-settings-form";

const TABS = {
  contas:
    "Onde o dinheiro está (conta corrente, poupança, caixa), com saldo inicial e conta contábil de contrapartida. Cada lançamento pertence a uma conta.",
  rubricas:
    "Classificação dos rateios, em árvore pelo código, com a conta contábil usada na exportação para a contabilidade. Para mover alguns rateios para outra rubrica, clique no número da coluna Uso; ao excluir uma rubrica, os rateios dela vão para a rubrica pai.",
  formas:
    "Como o dinheiro foi pago ou recebido (Pix, dinheiro, cartão…); a conta padrão é sugerida nos novos lançamentos.",
  perfis:
    "Como o extrato OFX de cada banco é lido: um perfil por banco, aplicado automaticamente na próxima importação da conta.",
  mensalidades: "Defina os vencimentos e valores das mensalidades e os dados sugeridos nos lançamentos de registro.",
  site: "O que a página Transparência do site mostra das contas do grupo.",
  comprovantes: "Grupos de rubricas para notas fiscais e assinatura dos recibos de doação.",
} as const;
type Tab = keyof typeof TABS;

const TAB_TITLES: Record<Tab, string> = {
  contas: "contas",
  rubricas: "rubricas",
  formas: "formas de pagamento",
  perfis: "perfis de leitura",
  mensalidades: "mensalidades",
  site: "site",
  comprovantes: "comprovantes",
};

export async function generateMetadata({ params }: { params: Promise<{ aba: string }> }): Promise<Metadata> {
  const { aba } = await params;
  return { title: aba in TABS ? `Configurações: ${TAB_TITLES[aba as Tab]}` : "Configurações" };
}

/** Configurações › Contas, Rubricas, Formas de pagamento, Perfis de leitura e Mensalidades (`/financeiro/configuracoes/<aba>`). */
export default async function SettingsPage({ params }: { params: Promise<{ aba: string }> }) {
  const { aba } = await params;
  if (!(aba in TABS)) notFound();
  const tab = aba as Tab;
  const membership = await pageMember();
  const { db, groupId } = membership;
  if (!permittedSettings(membership).includes(tab)) notFound();

  const [
    { categories, paymentMethods: paymentMethodItems, accounts },
    feeSettings,
    feePrices,
    signature,
    registration,
    invoiceGroups,
    publication,
  ] = await Promise.all([
    registry.settingsCatalogs(db, groupId),
    fetchFeeSettings(db, groupId),
    fetchFeePrices(db, groupId),
    tab === "comprovantes" ? receipts.currentSignature(db, groupId) : Promise.resolve(null),
    tab === "mensalidades" ? fetchRegistrationSettings(db, groupId) : null,
    tab === "comprovantes" ? invoiceGroupSettings(db, groupId) : null,
    tab === "site" ? site.financePublication(db, groupId) : null,
  ]);
  const accountOptions = accounts.filter((a) => a.active).map((a) => ({ value: a.id, label: a.name }));

  let profileItems: ProfileItem[] = [];
  if (tab === "perfis") {
    const [{ profiles }, importRows] = await Promise.all([
      fetchImportProfiles(db, groupId),
      registry.profileImports(db, groupId),
    ]);
    const uses = profileAccountUses(importRows, accounts);
    profileItems = profiles.map((p) => ({
      id: p.id,
      name: p.name,
      format: p.format,
      updatedAt: p.updated_at,
      accounts: uses[p.id] ?? [],
      summary: p.format === "ofx" ? profileSettingsSummary(p.settings) : "—",
    }));
  }

  const tree = sortCategories(categories);
  // rascunho da tela de rubricas; ao salvar, o refresh traz o estado novo e a tela recomeça dele
  const savedCategories: SavedCategory[] = tree.map((c) => ({
    id: c.id,
    parent_id: c.parent_id,
    code: c.code,
    name: c.name,
    kind: c.kind,
    ledger_code: c.ledger_code,
    active: c.active,
    usage: c.usage,
    sells_items: c.sells_items,
    donation: c.donation,
    transfer: c.transfer,
  }));
  const categoriesVersion = savedCategories
    .map((c) =>
      [c.id, c.parent_id, c.code, c.name, c.ledger_code, c.active, c.sells_items, c.donation, c.transfer, c.usage].join(
        "|",
      ),
    )
    .join(";");

  return (
    <div className="shell">
      <AppHeader member={membership} current="/financeiro/configuracoes" />
      <PageBody width="narrow" className="gap-4">
        <PageHeader
          title="Configurações"
          crumbs={settingsCrumbs(tab)}
          tabs={<SettingsTabs current={tab} member={membership} />}
          description={
            tab === "contas" || tab === "formas"
              ? `${TABS[tab]} Inativas saem dos novos lançamentos e continuam nos antigos; só se exclui o que nunca foi usado.`
              : tab === "rubricas"
                ? `${TABS[tab]} Inativas saem dos novos lançamentos e continuam nos antigos.`
                : TABS[tab]
          }
        />
        {tab === "contas" && <AccountsManager accounts={accounts} canEdit />}
        {tab === "perfis" && <ProfilesManager profiles={profileItems} />}
        {tab === "formas" && <PaymentMethodsManager items={paymentMethodItems} canEdit accounts={accountOptions} />}
        {tab === "mensalidades" && registration && (
          <BillingSettingsForm
            settings={feeSettings}
            categories={tree}
            prices={feePrices}
            registration={registration}
            currentYear={currentYear()}
          />
        )}
        {tab === "comprovantes" && invoiceGroups && (
          <div className="grid gap-4">
            {membership.can("recibos:emitir") && <InvoiceGroupSettings {...invoiceGroups} />}
            <ReceiptSettingsForm signature={signature} canEdit={membership.can("recibos:configurar")} />
          </div>
        )}
        {publication && <FinancePublicationForm {...publication} canEdit />}
        {tab === "rubricas" && <CategoriesManager key={categoriesVersion} categories={savedCategories} canEdit />}
      </PageBody>
    </div>
  );
}

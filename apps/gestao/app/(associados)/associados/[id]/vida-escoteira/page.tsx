import type { Metadata } from "next";
import { cache } from "react";
import { titleCasePt } from "@geas/ui/lib/text";
import { notFound } from "next/navigation";
import { PageBody } from "@geas/ui";
import { SectionBody, SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { AssociateFact, AssociatePageHeader } from "@/components/associates/associate-page-header";
import { AppHeader } from "@/components/associates/app-header";
import { barRange, MissingPromise, StarsByBranch } from "@/components/associates/life/life-card";
import { LifeBar, LifeLegend } from "@/components/associates/life/life-bar";
import {
  AddEventButton,
  ExclusionsEditor,
  NotesEditor,
  PeriodsEditor,
  StarsEditor,
  SuggestionCard,
} from "@/components/associates/life/life-editors";
import { MismatchNotice, StarNotice } from "@/components/associates/life/life-notices";
import { LifeTimeline } from "@/components/associates/life/life-timeline";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { todayISO } from "@/lib/associates/model";
import {
  lifeMismatch,
  lifeSummary,
  missingSuggestions,
  starsLabel,
  suggestPeriods,
  timeline,
  yearsLabel,
} from "@/lib/associates/scout-life";
import { dateBR } from "@/lib/format";
import * as associates from "@/lib/server/associates/associates";
import * as functionsData from "@/lib/server/associates/functions";
import * as life from "@/lib/server/associates/scout-life";
import { hasRecord } from "@/lib/associates/access";
import { getSession, pageSession } from "@/lib/server/session";

/** Uma leitura por requisição, para o título e a página. */
const loadAssociate = cache(associates.get);

/** Aba do navegador com o nome da pessoa: várias fichas abertas ficam identificáveis. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [{ id }, { member }] = await Promise.all([params, getSession()]);
  const associate = member && /^[0-9a-f-]{36}$/i.test(id) ? await loadAssociate(member.db, member.groupId, id) : null;
  return { title: associate ? `${titleCasePt(associate.name)}: vida escoteira` : "Vida escoteira" };
}

/**
 * Vida escoteira de um associado: resumo (barra, anos, estrelas por ramo), avisos (estrela a entregar, vigente diferente
 * do cadastro), a linha do tempo vertical com os eventos do cadastro e os lançados à mão, e a edição de períodos,
 * estrelas e anotações (`associados:editar-vida-escoteira`).
 */
export default async function LifePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const associate = await loadAssociate(db, groupId, id);
  if (!associate || !hasRecord(associate)) notFound();

  const [{ moves, movements }, functions, data] = await Promise.all([
    associates.history(db, id),
    functionsData.listOf(db, id),
    life.ofAssociate(db, id),
  ]);
  const today = todayISO();
  const canEdit = member.can("associados:editar-vida-escoteira");
  const summary = lifeSummary({
    periods: data.periods,
    promiseDate: associate.promise_date,
    records: data.stars,
    exclusions: data.exclusions,
    today,
  });
  const mismatch = lifeMismatch({ associate, periods: data.periods, functions, moves, movements, today });
  const suggestion = missingSuggestions(
    suggestPeriods({ branch: associate.branch, movements, moves, functions, today }),
    data.periods,
  );
  const years = timeline({
    periods: data.periods,
    promiseDate: associate.promise_date,
    moves,
    movements,
    stars: summary.stars,
    events: data.events,
    exclusions: data.exclusions,
    today,
  });
  const { from, to } = barRange(data.periods, summary, today);
  const pendingBefore = summary.stars.filter((s) => s.status === "pendente" && s.n < (summary.pending?.n ?? 0)).length;

  return (
    <div className="shell">
      <AppHeader current={`/associados/${id}/vida-escoteira`} member={member} />
      <PageBody width="narrow">
        <AssociatePageHeader associate={associate} view="vida-escoteira">
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4 lg:grid-cols-5">
            <AssociateFact label="Promessa">
              <span className="num">{associate.promise_date ? dateBR(associate.promise_date) : "—"}</span>
            </AssociateFact>
            <AssociateFact label="Tempo de atividade">{yearsLabel(summary.years)}</AssociateFact>
            <AssociateFact label="Estrelas conquistadas">{starsLabel(summary.years)}</AssociateFact>
            {summary.next && (
              <AssociateFact label="Próxima estrela">
                <span className="num">
                  {summary.next.n}ª em {dateBR(summary.next.dueOn)}
                </span>
              </AssociateFact>
            )}
            {summary.hasGaps && <AssociateFact label="Lacunas">Sim</AssociateFact>}
          </dl>
        </AssociatePageHeader>

        {!associate.promise_date && (
          <MissingPromise associateId={id} canWrite={member.can("associados:editar-cadastro")} />
        )}
        {summary.pending && (
          <StarNotice
            associateId={id}
            star={summary.pending}
            previous={pendingBefore}
            canEdit={canEdit}
            today={today}
          />
        )}
        {mismatch && <MismatchNotice associateId={id} mismatch={mismatch} canEdit={canEdit} today={today} />}

        {data.periods.length > 0 && (
          <SectionCard aria-labelledby="life-overview-title">
            <SectionHeader title="Resumo da atividade" titleId="life-overview-title" />
            <SectionBody>
              <div className="flex items-center gap-3 num text-xs text-muted-foreground">
                <span>{from.slice(0, 4)}</span>
                <LifeBar
                  today={today}
                  periods={data.periods}
                  exclusions={data.exclusions}
                  promiseDate={associate.promise_date}
                  stars={summary.stars}
                  from={from}
                  to={to}
                  label={`Vida escoteira de ${from.slice(0, 4)} a ${to.slice(0, 4)}`}
                />
                <span>{to.slice(0, 4)}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <LifeLegend branches={data.periods.map((p) => p.branch)} />
                <StarsByBranch byBranch={summary.byBranch} />
              </div>
            </SectionBody>
          </SectionCard>
        )}

        {suggestion.length > 0 && <SuggestionCard associateId={id} periods={suggestion} canEdit={canEdit} />}

        <SectionCard aria-labelledby="timeline-title">
          <SectionHeader
            title="Linha do tempo"
            titleId="timeline-title"
            description="Promessa, entradas, passagens, períodos, estrelas e os eventos do histórico."
          >
            {canEdit && <AddEventButton associateId={id} today={today} />}
          </SectionHeader>
          <LifeTimeline
            years={years}
            associateId={id}
            canEdit={canEdit}
            today={today}
            periods={data.periods}
            initialEntryId={
              !member.can("associados:revisar-cadastro")
                ? undefined
                : movements.filter(({ kind }) => kind === "entrada").at(-1)?.id
            }
          />
        </SectionCard>

        <PeriodsEditor associateId={id} periods={data.periods} canEdit={canEdit} today={today} />
        <ExclusionsEditor associateId={id} exclusions={data.exclusions} canEdit={canEdit} today={today} />
        <StarsEditor associateId={id} stars={summary.stars} canEdit={canEdit} today={today} />
        <NotesEditor associateId={id} notes={data.notes} canEdit={canEdit} />
      </PageBody>
    </div>
  );
}

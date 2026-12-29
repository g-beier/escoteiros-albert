"use client";

import { useEffect, useMemo, useState, useTransition, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  importStatementLines,
  previewStatementImport,
  saveImportProfile,
  type ImportProfile,
} from "@/app/(financeiro)/financeiro/extrato/importar/actions";
import { ignoreStatementLines } from "@/app/(financeiro)/financeiro/extrato/actions";
import type { ImportPreview } from "@/lib/finance/import-schema";
import { dateBR, money } from "@/lib/format";
import { ImportReview } from "@/components/finance/import/import-review";
import { BalanceChecks } from "@/components/finance/import/opening-balance-check";
import { IconChevronRight, IconAlertTriangle } from "@tabler/icons-react";
import { IgnoreList, KindPrefixes } from "@/components/finance/import/profile-options";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { FilePicker } from "@geas/ui/components/file-picker";
import { Label } from "@geas/ui/components/label";
import {
  dropZeroLines,
  isOfx,
  newOfxSettings,
  ofxSettingsFromProfile,
  otherBankThanAccount,
  signatureBank,
  parseTextList,
  profileForAccount,
  reconciliationHref,
  sameSettings,
  toImportLines,
} from "@/lib/finance/import-flow";
import {
  applyOfxProfile,
  decodeBytes,
  readOfx,
  suggestKindPrefixes,
  type OfxProfileSettings,
  type OfxStatement,
} from "@/lib/finance/statement-import";

export type ImportAccount = { id: string; name: string; bank: string | null };

type LoadedFile = { name: string; statement: OfxStatement };

const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Hash curto (djb2) para comparar listas de linhas sem guardá-las. */
function hashText(text: string) {
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return (hash >>> 0).toString(36);
}

/** Período da importação: o declarado no arquivo, ampliado para cobrir todas as linhas. */
function importPeriod(statement: OfxStatement) {
  const dates = statement.lines.map((line) => line.date).sort();
  const from = [statement.periodFrom, dates[0]].filter(Boolean).sort()[0];
  const to = [statement.periodTo, dates[dates.length - 1]].filter(Boolean).sort().at(-1);
  return { from, to };
}

/**
 * Importação de extrato OFX. A conta (o banco) é escolhida pela pessoa em cada importação: alguns OFX
 * são convertidos de outros formatos e não trazem banco/conta confiáveis. O perfil de leitura (separar MEMO,
 * prefixos de tipo, linhas a ignorar) é o da última importação da conta, aplicado sozinho e salvo ao importar.
 */
export function StatementImporter({
  accounts,
  profiles,
  lastProfiles,
  accountId: initialAccountId,
}: {
  accounts: ImportAccount[];
  profiles: ImportProfile[];
  /** Perfil da última importação de cada conta. */
  lastProfiles: Record<string, string>;
  accountId: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [, startNavigation] = useTransition();
  const [accountId, setAccountId] = useState(initialAccountId);
  const [file, setFile] = useState<LoadedFile | null>(null);
  const [profile, setProfile] = useState<ImportProfile | null>(null);
  const [settings, setSettings] = useState<OfxProfileSettings | null>(null);
  const [ignoreText, setIgnoreText] = useState("");

  const account = accounts.find((item) => item.id === accountId);

  /** Perfil e ajustes de leitura para a conta e o arquivo. */
  function loadReading(forAccount: string, statement: OfxStatement) {
    const match = profileForAccount(profiles, lastProfiles[forAccount], statement.signature) ?? null;
    const next = match
      ? ofxSettingsFromProfile(match.settings)
      : newOfxSettings(statement.lines.map((line) => line.description));
    setProfile(match);
    setSettings(next);
    setIgnoreText((next.ignoreIf ?? []).join("\n"));
  }

  function chooseAccount(id: string) {
    setAccountId(id);
    if (file) loadReading(id, file.statement);
    // recarrega a lista de importações recentes da conta, sem perder o arquivo carregado
    startNavigation(() =>
      router.replace(`/financeiro/extrato/importar?conta=${encodeURIComponent(id)}`, { scroll: false }),
    );
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    if (!chosen) return;
    if (chosen.size > MAX_FILE_BYTES) {
      toast.error("Arquivo grande demais (máximo 10 MB).");
      return;
    }
    const { text } = decodeBytes(new Uint8Array(await chosen.arrayBuffer()));
    if (!isOfx(text)) {
      toast.error("Envie o extrato em OFX. Nos bancos, procure por “Exportar extrato” → OFX (Money/Quicken).");
      return;
    }
    const statement = readOfx(text);
    setFile({ name: chosen.name, statement });
    loadReading(accountId, statement);
  }

  const view = useMemo(() => {
    if (!file || !settings) return null;
    const applied: OfxProfileSettings = { ...settings, ignoreIf: parseTextList(ignoreText) };
    return {
      settings: applied,
      statement: dropZeroLines(applyOfxProfile(file.statement, applied)),
      suggestions: suggestKindPrefixes(file.statement.lines.map((line) => line.description)),
    };
  }, [file, settings, ignoreText]);

  const statement = view?.statement ?? null;

  // Pré-conferência no banco: novas, já importadas, suspeitas (desmarcadas por padrão) e órfãs.
  const [preview, setPreview] = useState<{ key: string; data: ImportPreview | null; error?: string } | null>(null);
  const [includedSuspects, setIncludedSuspects] = useState<Set<number>>(new Set());
  // Ignorar as que não vieram no arquivo muda linhas já importadas: só quando a pessoa marca, nunca por padrão.
  const [ignoreOrphans, setIgnoreOrphans] = useState(false);
  // muda quando a conta ou o que define a impressão digital muda (não ao separar tipo/contraparte)
  const linesHash = useMemo(
    () =>
      statement
        ? hashText(
            statement.lines.map((l) => `${l.date};${l.amountCents};${l.description};${l.externalId ?? ""}`).join("\n"),
          )
        : "",
    [statement],
  );
  const previewKey = account && statement ? `${account.id}|${statement.lines.length}|${linesHash}` : "";
  useEffect(() => {
    if (!previewKey || !account || !statement) return;
    let current = true;
    const period = importPeriod(statement);
    previewStatementImport({
      accountId: account.id,
      periodFrom: period.from ?? null,
      periodTo: period.to ?? null,
      lines: toImportLines(statement.lines),
    }).then((result) => {
      if (!current) return;
      setPreview({ key: previewKey, data: result.data ?? null, error: result.error });
      setIncludedSuspects(new Set());
    });
    return () => {
      current = false;
    };
    // previewKey resume conta + linhas; statement/account vêm junto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey]);
  const checked = preview?.key === previewKey ? preview.data : null;
  const previewLoading = !!previewKey && preview?.key !== previewKey;
  const statusOf = (index: number) => checked?.lines[index]?.status;
  const counts = { nova: 0, importada: 0, suspeita: 0 };
  checked?.lines.forEach((line) => {
    counts[line.status] += 1;
  });
  const openOrphans = checked?.orphans.filter((orphan) => orphan.status === "aberta") ?? [];
  const willInsert = counts.nova + includedSuspects.size;

  const changed =
    profile === null ||
    (view !== null &&
      (!sameSettings(profile.settings, view.settings) || profile.header_signature !== file?.statement.signature));
  // Arquivo de outro banco que as importações anteriores da conta: pede confirmação explícita.
  const accountProfile = profiles.find((item) => item.id === lastProfiles[accountId]);
  const otherBank = !!file && otherBankThanAccount(accountProfile, file.statement.signature);
  const [bankConfirmed, setBankConfirmed] = useState<string | null>(null);
  const bankKey = `${accountId}|${file?.name ?? ""}|${file?.statement.signature ?? ""}`;
  const bankOk = !otherBank || bankConfirmed === bankKey;
  const [saveReading, setSaveReading] = useState(true);
  const canImport =
    !!account && !!statement && statement.lines.length > 0 && !!checked && willInsert > 0 && bankOk && !pending;

  function profileName() {
    // arquivo de outro banco: o perfil novo leva o nome do banco do arquivo, não o da conta
    const bank = otherBank ? signatureBank(file?.statement.signature) : "";
    const base = `${bank && !bank.startsWith("banco de código") ? bank : account?.name || "Banco"} OFX`;
    const taken = new Set(profiles.map((item) => item.name.toLowerCase()));
    if (!taken.has(base.toLowerCase())) return base;
    for (let n = 2; ; n += 1) if (!taken.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`;
  }

  function runImport() {
    if (!canImport || !file || !view || !statement || !account) return;
    startTransition(async () => {
      let usedProfileId = profile?.id ?? null;
      // O perfil do banco é salvo (ou atualizado) junto com a importação, para as próximas, se a pessoa quiser.
      if (changed && saveReading) {
        const saved = await saveImportProfile({
          id: profile?.id ?? null,
          name: profile?.name ?? profileName(),
          format: "ofx",
          headerSignature: file.statement.signature,
          settings: view.settings,
        });
        if (saved.error || !saved.data) {
          toast.error(saved.error ?? "Não foi possível salvar o perfil de leitura.");
          return;
        }
        usedProfileId = saved.data.id;
      }
      const period = importPeriod(statement);
      const result = await importStatementLines({
        accountId: account.id,
        profileId: usedProfileId,
        profileSettings: view.settings,
        fileName: file.name,
        periodFrom: period.from ?? null,
        periodTo: period.to ?? null,
        openingBalanceCents: statement.openingBalanceCents ?? null,
        closingBalanceCents: statement.closingBalanceCents ?? null,
        // suspeitas desmarcadas vão com skip: o banco numera as ocorrências pelo arquivo inteiro
        lines: toImportLines(statement.lines).map((line, index) =>
          statusOf(index) === "suspeita" && !includedSuspects.has(index) ? { ...line, skip: true } : line,
        ),
      });
      if (result.error || !result.data) {
        toast.error(result.error ?? "Não foi possível importar o extrato.");
        return;
      }
      toast.success(result.success);
      if (ignoreOrphans && openOrphans.length) {
        const ignored = await ignoreStatementLines(
          openOrphans.map((orphan) => orphan.id),
          "Não consta no extrato importado depois",
        );
        if (ignored.error) toast.error(`As linhas antigas não foram ignoradas: ${ignored.error}`);
      }
      router.push(reconciliationHref(account.id, period.from, period.to));
    });
  }

  const period = statement ? importPeriod(statement) : null;
  const totals = statement?.totals;
  const lineWord = (n: number) => (n === 1 ? "linha" : "linhas");

  return (
    <>
      <SectionCard aria-labelledby="import-file-title">
        <SectionHeader
          title="1. Banco e arquivo OFX"
          titleId="import-file-title"
          description="Escolha a conta do banco deste extrato. Nada é gravado até você confirmar."
        />
        <div className="grid items-start gap-3 p-4 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
          <div className="grid gap-1.5">
            <Label htmlFor="import-account">Conta</Label>
            <OptionSelect
              id="import-account"
              value={accountId}
              onValueChange={chooseAccount}
              placeholder="Escolha o banco…"
              invalid={!!file && !account}
              options={accounts.map((item) => ({
                value: item.id,
                label: item.bank && item.bank !== item.name ? `${item.name} (${item.bank})` : item.name,
              }))}
            />
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="import-file">Arquivo do extrato</Label>
            <FilePicker
              id="import-file"
              text={file ? file.name : "Escolher arquivo OFX…"}
              accept=".ofx,application/x-ofx"
              onChange={onFile}
            />
          </div>
          {file && !account && (
            <p className="m-0 text-xs font-medium text-destructive sm:col-span-2">
              Escolha a conta do banco deste extrato para conferir e importar.
            </p>
          )}
          {otherBank && account && (
            <div className="grid gap-2 rounded-md bg-warning-soft px-3 py-2.5 text-xs sm:col-span-2">
              <p className="m-0 flex items-start gap-2 text-pretty">
                <IconAlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                <span>
                  <strong>Este arquivo parece ser de outro banco.</strong> Ele é de{" "}
                  {signatureBank(file?.statement.signature)}, mas as importações anteriores de{" "}
                  <strong>{account.name}</strong> eram de {signatureBank(accountProfile?.header_signature)}. Confira a
                  conta escolhida.
                </span>
              </p>
              <Label className="pl-6 font-normal">
                <Checkbox
                  checked={bankConfirmed === bankKey}
                  onCheckedChange={(value) => setBankConfirmed(value === true ? bankKey : null)}
                />
                O arquivo é mesmo da conta {account.name}
              </Label>
            </div>
          )}
        </div>
      </SectionCard>

      {file && view && statement && (
        <SectionCard aria-labelledby="import-review-title">
          <SectionHeader
            title="2. Conferência"
            titleId="import-review-title"
            description="Confira o que vai entrar. As linhas entram abertas, para conciliar depois; as já importadas são puladas."
          />
          <div className="grid gap-5 p-4">
            <div className="grid gap-1 text-sm">
              <p className="m-0 text-pretty">
                <strong className="num">{statement.lines.length}</strong> {lineWord(statement.lines.length)}
                {period?.from && period.to && (
                  <>
                    {" "}
                    de <span className="num">{dateBR(period.from)}</span> a{" "}
                    <span className="num">{dateBR(period.to)}</span>
                  </>
                )}
                {totals && (
                  <>
                    {" · "}entradas <span className="num font-medium text-success">{brl(totals.creditsCents)}</span>
                    {" · "}saídas <span className="num font-medium text-destructive">{brl(totals.debitsCents)}</span>
                  </>
                )}
              </p>
              {checked ? (
                <p className="m-0 text-pretty text-muted-foreground">
                  <strong className="num text-foreground">{counts.nova}</strong> {counts.nova === 1 ? "nova" : "novas"}
                  {" · "}
                  <strong className="num text-foreground">{counts.importada}</strong> já{" "}
                  {counts.importada === 1 ? "importada (pulada)" : "importadas (puladas)"}
                  {counts.suspeita > 0 && (
                    <>
                      {" · "}
                      <strong className="num text-warning">{counts.suspeita}</strong>{" "}
                      {counts.suspeita === 1 ? "possível repetida" : "possíveis repetidas"}
                    </>
                  )}
                </p>
              ) : (
                <p className="m-0 text-muted-foreground">
                  {account ? "Conferindo com o que já foi importado nesta conta…" : "Escolha a conta para conferir."}
                </p>
              )}
              {statement.lines.length === 0 && (
                <p className="m-0 font-medium text-destructive">Nenhuma linha para importar neste arquivo.</p>
              )}
              {preview?.key === previewKey && preview.error && (
                <p className="m-0 font-medium text-destructive">
                  Não foi possível conferir com o que já existe: {preview.error}
                </p>
              )}
            </div>

            <BalanceChecks accountId={account?.id} date={period?.from} statement={statement} />

            {counts.suspeita > 0 && (
              <p className="m-0 text-xs text-pretty text-muted-foreground">
                <strong className="text-foreground">Possíveis repetidas</strong> têm a mesma data e valor de uma linha
                já importada, mas outra identificação (comum em OFX convertido de novo). Ficam de fora; marque na tabela
                as que forem movimentos diferentes de verdade.
              </p>
            )}

            {checked && checked.orphans.length > 0 && (
              <section aria-labelledby="orphans-title" className="grid gap-2 text-xs">
                <h3 id="orphans-title" className="m-0 text-sm font-semibold">
                  {checked.orphans.length}{" "}
                  {checked.orphans.length === 1
                    ? "linha já importada não veio neste arquivo"
                    : "linhas já importadas não vieram neste arquivo"}
                </h3>
                <p className="m-0 text-pretty text-muted-foreground">
                  {checked.orphans.length === 1
                    ? "Está no período do arquivo, mas o banco não a mandou desta vez (por exemplo, um movimento que estava pendente num extrato parcial). Continua como está, a não ser que você escolha ignorá-la."
                    : "Estão no período do arquivo, mas o banco não as mandou desta vez (por exemplo, movimentos que estavam pendentes num extrato parcial). Continuam como estão, a não ser que você escolha ignorá-las."}
                </p>
                <ul className="m-0 grid list-none gap-1 p-0">
                  {checked.orphans.map((orphan) => (
                    <li key={orphan.id}>
                      <span className="num">{dateBR(orphan.date)}</span> {orphan.description}{" "}
                      <span className="num whitespace-nowrap">{money(orphan.amountCents / 100)}</span>
                      {orphan.status === "conciliada" && (
                        <strong className="text-warning"> (já conciliada com um lançamento: confira)</strong>
                      )}
                    </li>
                  ))}
                </ul>
                {openOrphans.length > 0 && (
                  <Label className="font-normal">
                    <Checkbox checked={ignoreOrphans} onCheckedChange={(value) => setIgnoreOrphans(value === true)} />
                    Ignorar{" "}
                    {openOrphans.length === 1 ? "a que está aberta" : `as ${openOrphans.length} que estão abertas`} ao
                    importar (dá para reabrir na conciliação)
                  </Label>
                )}
              </section>
            )}

            <details className="group text-xs">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 font-semibold [&::-webkit-details-marker]:hidden">
                <IconChevronRight
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none"
                  aria-hidden
                />
                <span>
                  Ajustes de leitura
                  <span className="font-normal text-muted-foreground">
                    {profile ? ` · perfil “${profile.name}”` : " · arquivo novo, ajustes sugeridos"}
                    {profile && changed ? " (alterados)" : ""}
                  </span>
                </span>
              </summary>
              <div className="mt-3 grid gap-5 rounded-md bg-muted/40 p-3">
                <Label className="font-normal">
                  <Checkbox
                    checked={!!view.settings.memoSplit}
                    onCheckedChange={(checked) => setSettings({ ...view.settings, memoSplit: checked === true })}
                  />
                  Separar a descrição em tipo e contraparte quando vier como “Tipo - Nome - …” (formato do Nubank)
                </Label>
                <KindPrefixes
                  selected={view.settings.kindPrefixes ?? []}
                  suggestions={view.suggestions}
                  onChange={(kindPrefixes) => setSettings({ ...view.settings, kindPrefixes })}
                />
                <IgnoreList id="import-ignore" value={ignoreText} onChange={setIgnoreText} />
              </div>
            </details>

            <ImportReview
              statement={statement}
              statuses={checked?.lines}
              includedSuspects={includedSuspects}
              onToggleSuspect={(index) =>
                setIncludedSuspects((set) => {
                  const next = new Set(set);
                  if (next.has(index)) next.delete(index);
                  else next.add(index);
                  return next;
                })
              }
            />
          </div>

          <div
            data-sticky-footer
            className="sticky bottom-0 z-20 grid gap-3 border-t bg-card px-4 py-3 sm:flex sm:items-center sm:justify-between"
          >
            <div className="grid min-w-0 gap-1 text-xs">
              {account && checked ? (
                <p className="m-0 text-sm text-pretty">
                  Entram <strong className="num">{willInsert}</strong> {lineWord(willInsert)} em{" "}
                  <strong>{account.name}</strong>
                  {counts.importada + counts.suspeita - includedSuspects.size > 0 && (
                    <span className="text-muted-foreground">
                      {" "}
                      · <span className="num">{counts.importada + counts.suspeita - includedSuspects.size}</span> de
                      fora
                    </span>
                  )}
                  {openOrphans.length > 0 && (
                    <span className="text-muted-foreground">
                      {" "}
                      ·{" "}
                      {ignoreOrphans
                        ? `${openOrphans.length} ${openOrphans.length === 1 ? "antiga ignorada" : "antigas ignoradas"}`
                        : `${openOrphans.length} ${openOrphans.length === 1 ? "antiga continua aberta" : "antigas continuam abertas"}`}
                    </span>
                  )}
                </p>
              ) : (
                <p className="m-0 text-sm text-muted-foreground">
                  {account ? "Conferindo…" : "Escolha a conta para importar."}
                </p>
              )}
              {account && changed && (
                <Label className="font-normal text-muted-foreground">
                  <Checkbox checked={saveReading} onCheckedChange={(value) => setSaveReading(value === true)} />
                  {profile
                    ? `Guardar os ajustes de leitura no perfil “${profile.name}”`
                    : `Guardar os ajustes de leitura como perfil “${profileName()}”`}
                </Label>
              )}
            </div>
            <Button onClick={runImport} disabled={!canImport} className="shrink-0">
              {pending
                ? "Importando…"
                : !account
                  ? "Escolha a conta"
                  : previewLoading
                    ? "Conferindo…"
                    : !bankOk
                      ? "Confirme a conta"
                      : `Importar ${willInsert} ${lineWord(willInsert)}`}
            </Button>
          </div>
        </SectionCard>
      )}
    </>
  );
}

const brl = (cents: number) => money(cents / 100);

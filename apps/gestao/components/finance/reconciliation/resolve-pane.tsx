"use client";

import { useId, useState, type ReactNode } from "react";
import { IconArrowBackUp, IconCheck, IconLink, IconPlus, IconSearch } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Input } from "@geas/ui/components/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@geas/ui/components/input-group";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { RadioGroup, RadioGroupItem } from "@geas/ui/components/radio-group";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { CategoryPicker } from "@/components/finance/entries/category-picker";
import { RowActionsButton, type RowActionGroups } from "@/components/shell/row-actions";
import type { CategoryItem } from "@/lib/finance/categories";
import { ENTRY_NAME_LABEL } from "@/lib/finance/entry-name";
import {
  chosenEntryName,
  defaultResolveMode,
  entryCandidates,
  guessPaymentMethod,
  IGNORE_REASONS,
  ignoreReasonText,
  lineSuggestion,
  matchText,
  OTHER_REASON,
  searchEntries,
  selectionSummary,
  statementDate,
  suggestedEntryName,
  type NameChoice,
  type OpenEntry,
  type OpenLine,
  type ResolveMode,
  type StatementUndo,
  type Suggestions,
} from "@/lib/finance/reconciliation";
import { dateBR, shortOfxId, timeBR } from "@/lib/format";
import { Amount, brl, plural, type PaymentMethodOption } from "./parts";
import type { BoardLine, LinkSet } from "./reconciliation-board";

/** Mais que isto na busca não ajuda a escolher: pede-se um nome mais completo. */
const SEARCH_VISIBLE = 50;

/** Título do painel. Recebe o foco (pelo quadro) quando a tela passa sozinha para outra linha ou abre no celular. */
function PaneHeader({ title, detail, cents }: { title: string; detail: ReactNode; cents: number }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h2 tabIndex={-1} data-copy className="m-0 text-lg font-semibold break-words outline-none">
          {title}
        </h2>
        <p className="m-0 text-xs break-words text-muted-foreground">{detail}</p>
      </div>
      <Amount cents={cents} className="text-lg" />
    </div>
  );
}

const lineDetail = (line: OpenLine) => (
  <>
    <span className="num">
      {dateBR(line.date)}
      {line.time && ` ${timeBR(line.time)}`}
    </span>
    {line.kind && !line.description.includes(line.kind) && ` · ${line.kind}`}
    {line.counterparty && line.description !== line.counterparty && ` · ${line.description}`}
    {line.externalId && ` · ID ${shortOfxId(line.externalId)}`}
  </>
);

const Footer = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">{children}</div>
);

const beforeText = ({ name, date, account }: StatementUndo) =>
  [name && `nome “${name}”`, date && `data ${dateBR(date)}`, account && "sem conta"].filter(Boolean).join(", ");

/** Linha já resolvida: com o que ficou ligada (ou por que foi ignorada) e como desfazer. */
export function ResolvedPane({
  line,
  link,
  pending,
  onUnlink,
  onReopen,
}: {
  line: BoardLine;
  link: LinkSet | undefined;
  pending: boolean;
  onUnlink: () => void;
  onReopen: () => void;
}) {
  const others = link?.lines.filter((l) => l.id !== line.id) ?? [];
  return (
    <section aria-label="Linha do extrato" className="grid content-start gap-4 p-4">
      <PaneHeader title={line.counterparty || line.description} detail={lineDetail(line)} cents={line.amountCents} />
      {line.status === "ignorada" ? (
        <p className="m-0">Ignorada: {line.reason}</p>
      ) : (
        <div className="grid gap-2">
          <h3 className="m-0 text-sm font-semibold">Conciliada com</h3>
          <ul className="m-0 list-none divide-y rounded-md border p-0">
            {link?.entries.map((entry) => (
              <li key={entry.id} className="flex items-center gap-3 px-3 py-2">
                <span className="min-w-0 flex-1">
                  <Link href={`/financeiro/lancamentos/${entry.id}`} className="font-medium hover:underline">
                    {entry.name}
                  </Link>
                  <span className="block num text-xs text-muted-foreground">{dateBR(entry.date)}</span>
                  {entry.before && (
                    <span className="block text-xs break-words text-muted-foreground">
                      Antes de conciliar: {beforeText(entry.before)}. Desfazer devolve.
                    </span>
                  )}
                </span>
                <Amount cents={entry.totalCents} />
              </li>
            ))}
          </ul>
          {others.length > 0 && (
            <p className="m-0 text-xs text-muted-foreground">
              Junto com {plural(others.length, "outra linha", "outras linhas")} do extrato:{" "}
              {others.map((l) => `${dateBR(l.date)} ${brl(l.amountCents)}`).join("; ")}. Desfazer solta todas.
            </p>
          )}
        </div>
      )}
      <Footer>
        <Button variant="outline" disabled={pending} onClick={line.status === "ignorada" ? onReopen : onUnlink}>
          <IconArrowBackUp data-icon="inline-start" aria-hidden />{" "}
          {line.status === "ignorada" ? "Reabrir" : "Desfazer vínculo"}
        </Button>
      </Footer>
    </section>
  );
}

export type QuickEntry = { lineId: string; name: string; paymentMethodId: string; categoryId?: string };

/** Uma linha aberta (ou várias marcadas): vincular a lançamentos, criar o que falta ou ignorar. */
export function ResolvePane({
  lines,
  entries,
  suggestions,
  accountName,
  categories,
  paymentMethods,
  createHref,
  entryMenu,
  pending,
  chosenMode,
  onMode,
  onUncheck,
  onLink,
  onReject,
  onCreate,
  onCreateMany,
  onIgnore,
}: {
  lines: OpenLine[];
  entries: OpenEntry[];
  suggestions: Suggestions;
  accountName: string;
  categories: CategoryItem[];
  paymentMethods: PaymentMethodOption[];
  /** Formulário completo, já preenchido com a linha. */
  createHref: (line: OpenLine) => string;
  entryMenu: (entry: OpenEntry) => RowActionGroups;
  pending: boolean;
  /** Escolhido com linhas marcadas: continua valendo quando se marca mais uma. */
  chosenMode: ResolveMode | null;
  onMode: (mode: ResolveMode) => void;
  onUncheck: (lineIds: string[]) => void;
  /** `names`: só os lançamentos que mudam de nome. */
  onLink: (entryIds: string[], names: Record<string, string>) => void;
  onReject: (entryId: string) => void;
  onCreate: (entry: QuickEntry) => void;
  onCreateMany: () => void;
  onIgnore: (reason: string) => void;
}) {
  const id = useId();
  const single = lines.length === 1 ? lines[0] : null;
  const suggestion = single ? lineSuggestion(single.id, suggestions) : { entryIds: [], pair: false };
  const candidates = entryCandidates(lines, entries, suggestions);
  const total = lines.reduce((sum, l) => sum + l.amountCents, 0);
  const [mode, setMode] = useState<ResolveMode>(() => chosenMode ?? defaultResolveMode(lines, candidates));
  // criar a partir destas repetiria um lançamento que já existe
  const matched = single ? [] : lines.filter((l) => lineSuggestion(l.id, suggestions).entryIds.length > 0);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Set<string>>(() => new Set(suggestion.pair ? suggestion.entryIds : []));

  const [names, setNames] = useState<Record<string, NameChoice>>({});
  const [showNameErrors, setShowNameErrors] = useState(false);

  // só o que ainda está aberto: a lista muda depois de cada ação
  const chosen = entries.filter((e) => picked.has(e.id));
  const found = query.trim() ? searchEntries(entries, query) : candidates;
  const shown = [...chosen.filter((e) => !found.includes(e)), ...found.slice(0, SEARCH_VISIBLE)];
  const summary = selectionSummary(
    lines.map((l) => l.amountCents),
    chosen.map((e) => e.totalCents),
  );
  const toggle = (entryId: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(entryId)) next.add(entryId);
      return next;
    });

  const submitLink = () => {
    const results = chosen.map((entry) => ({ entry, ...chosenEntryName(entry, lines[0], names[entry.id]) }));
    const wrong = results.find((r) => r.error);
    if (wrong) {
      setShowNameErrors(true);
      document.getElementById(`${id}-${wrong.entry.id}-text`)?.focus();
      return;
    }
    onLink(
      chosen.map((e) => e.id),
      Object.fromEntries(results.filter((r) => r.name !== r.entry.name).map((r) => [r.entry.id, r.name])),
    );
  };

  return (
    <section aria-label="Resolver" className="grid content-start gap-4 p-4">
      {single ? (
        <PaneHeader title={single.counterparty || single.description} detail={lineDetail(single)} cents={total} />
      ) : (
        <PaneHeader
          title={`${lines.length} linhas marcadas`}
          detail="O que você escolher aqui vale para todas."
          cents={total}
        />
      )}
      <ToggleGroup
        variant="outline"
        aria-label="Como resolver"
        className="flex-wrap"
        value={[mode]}
        onValueChange={(value) => {
          if (!value[0]) return;
          setMode(value[0] as ResolveMode);
          onMode(value[0] as ResolveMode);
        }}
      >
        <ToggleGroupItem value="vincular">Vincular a um lançamento</ToggleGroupItem>
        <ToggleGroupItem value="criar">{single ? "Criar lançamento" : "Criar lançamentos"}</ToggleGroupItem>
        <ToggleGroupItem value="ignorar">Ignorar</ToggleGroupItem>
      </ToggleGroup>

      {mode === "vincular" && (
        <>
          <InputGroup>
            <InputGroupAddon align="inline-start">
              <IconSearch aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label="Buscar lançamento"
              placeholder="Buscar por nome ou valor"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </InputGroup>
          {shown.length ? (
            <ul aria-label="Lançamentos" className="m-0 list-none divide-y rounded-md border p-0">
              {shown.map((entry) => {
                const suggested = suggestion.entryIds.includes(entry.id);
                const match = single && matchText(single, entry);
                return (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center gap-x-2 pr-2 hover:bg-muted has-data-checked:bg-brand-purple-soft"
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2">
                      <Checkbox
                        checked={picked.has(entry.id)}
                        onCheckedChange={() => toggle(entry.id)}
                        aria-label={`Selecionar lançamento ${entry.name}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="font-medium break-words">{entry.name}</span>
                        {entry.unassigned && (
                          <Badge variant="outline" className="ml-1.5" title={`Ao vincular, passa para ${accountName}`}>
                            Sem conta
                          </Badge>
                        )}
                        <span className="block text-xs text-muted-foreground">
                          <span className="num">{dateBR(entry.date)}</span>
                          {entry.paymentMethodName && ` · ${entry.paymentMethodName}`}
                          {match && ` · ${match}`}
                        </span>
                      </span>
                      <Amount cents={entry.totalCents} />
                    </label>
                    {suggested && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        title="Não sugerir mais este par"
                        onClick={() => {
                          if (picked.has(entry.id)) toggle(entry.id);
                          onReject(entry.id);
                        }}
                      >
                        Não é este
                      </Button>
                    )}
                    <RowActionsButton groups={entryMenu(entry)} label={`Mais ações: ${entry.name}`} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="m-0 text-muted-foreground">
              {query.trim()
                ? "Nenhum lançamento aberto deste período com esse nome ou valor."
                : "Nenhum lançamento parecido neste período. Busque pelo nome ou crie um a partir desta linha."}
            </p>
          )}
          {found.length > SEARCH_VISIBLE && (
            <p className="m-0 text-xs text-muted-foreground">
              Mostrando {SEARCH_VISIBLE} de {found.length.toLocaleString("pt-BR")}. Escreva mais do nome.
            </p>
          )}
          {summary.canLink && (
            <ul aria-label="Como fica o lançamento" className="m-0 list-none divide-y rounded-md border p-0">
              {chosen.map((entry) => (
                <LinkOutcome
                  key={entry.id}
                  idPrefix={`${id}-${entry.id}`}
                  entry={entry}
                  line={lines[0]}
                  date={statementDate(lines)}
                  accountName={accountName}
                  titled={chosen.length > 1}
                  choice={names[entry.id]}
                  showError={showNameErrors}
                  onChoice={(choice) => setNames((current) => ({ ...current, [entry.id]: choice }))}
                />
              ))}
            </ul>
          )}
          <Footer>
            <span role="status" className="mr-auto">
              {!chosen.length ? (
                <span className="text-muted-foreground">
                  {single ? "Marque um ou mais lançamentos." : "Marque o lançamento que estas linhas pagam."}
                </span>
              ) : summary.manyToMany ? (
                <span className="text-warning">Com várias linhas, marque um lançamento só.</span>
              ) : summary.difference === 0 ? (
                <span className="inline-flex items-center gap-1 text-success">
                  <IconCheck className="size-4" aria-hidden /> As somas conferem
                </span>
              ) : (
                <>
                  Marcados: <strong className="num">{brl(summary.entries)}</strong>, diferença de{" "}
                  <strong className="num text-destructive">{brl(summary.difference)}</strong>
                </>
              )}
            </span>
            <Button data-ctrl-enter disabled={!summary.canLink || pending} onClick={submitLink}>
              <IconLink data-icon="inline-start" aria-hidden /> Vincular
            </Button>
          </Footer>
        </>
      )}
      {mode === "criar" &&
        (single ? (
          <QuickCreateForm
            line={single}
            categories={categories}
            paymentMethods={paymentMethods}
            fullHref={createHref(single)}
            pending={pending}
            onCreate={onCreate}
          />
        ) : (
          <>
            <p className="m-0">Um lançamento por linha, já conciliado. Você confere nome e forma de cada um antes.</p>
            {matched.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="m-0 min-w-0 flex-1 basis-60 text-warning">
                  {matched.length === 1
                    ? "1 das marcadas parece já ter lançamento: criar outro pode duplicar."
                    : `${matched.length} das marcadas parecem já ter lançamento: criar outros pode duplicar.`}
                </p>
                <Button variant="outline" disabled={pending} onClick={() => onUncheck(matched.map((l) => l.id))}>
                  {matched.length === 1 ? "Desmarcar essa" : `Desmarcar essas ${matched.length}`}
                </Button>
              </div>
            )}
            <Footer>
              <Button data-ctrl-enter disabled={pending} onClick={onCreateMany}>
                <IconPlus data-icon="inline-start" aria-hidden /> Conferir e criar {lines.length} lançamentos
              </Button>
            </Footer>
          </>
        ))}
      {mode === "ignorar" && <IgnoreForm id={id} pending={pending} onIgnore={onIgnore} />}
    </section>
  );
}

/** O que muda no lançamento ao vincular: a data e a conta são as do banco; o nome, quem concilia escolhe. */
function LinkOutcome({
  idPrefix,
  entry,
  line,
  date,
  accountName,
  titled,
  choice = { from: "gestao", text: "" },
  showError,
  onChoice,
}: {
  idPrefix: string;
  entry: OpenEntry;
  line: OpenLine;
  date: string;
  accountName: string;
  titled: boolean;
  choice?: NameChoice;
  showError: boolean;
  onChoice: (choice: NameChoice) => void;
}) {
  const fromStatement = suggestedEntryName(line);
  const error = showError ? chosenEntryName(entry, line, choice).error : undefined;
  const option = "flex min-h-9 cursor-pointer items-center gap-3";
  const caption = "w-24 shrink-0 text-xs text-muted-foreground";
  return (
    <li className="grid gap-2 px-3 py-2.5">
      {titled && <h3 className="m-0 text-sm font-semibold break-words">{entry.name}</h3>}
      <p className="m-0">
        Data:{" "}
        {entry.date === date ? (
          <>
            <strong className="num">{dateBR(date)}</strong>, igual à do banco
          </>
        ) : (
          <>
            <s className="num text-muted-foreground">{dateBR(entry.date)}</s> passa a{" "}
            <strong className="num">{dateBR(date)}</strong>, a do banco
          </>
        )}
        {entry.unassigned && (
          <>
            . Conta: passa a <strong>{accountName}</strong>
          </>
        )}
      </p>
      <div>
        <p id={`${idPrefix}-legend`} className="m-0 text-xs font-medium">
          {ENTRY_NAME_LABEL}
        </p>
        <RadioGroup
          value={choice.from}
          onValueChange={(from) => {
            onChoice({ ...choice, from: from as NameChoice["from"] });
            if (from === "outro") document.getElementById(`${idPrefix}-text`)?.focus();
          }}
          aria-labelledby={`${idPrefix}-legend`}
          className="gap-0"
        >
          <label className={option}>
            <RadioGroupItem value="gestao" />
            <span className={caption}>No Gestão</span>
            <span className="min-w-0 break-words">{entry.name}</span>
          </label>
          {fromStatement !== entry.name && (
            <label className={option}>
              <RadioGroupItem value="extrato" />
              <span className={caption}>No extrato</span>
              <span className="min-w-0 break-words">{fromStatement}</span>
            </label>
          )}
          <div className={option}>
            <label className="flex cursor-pointer items-center gap-3">
              <RadioGroupItem value="outro" />
              <span className={caption}>Outro</span>
            </label>
            <Input
              id={`${idPrefix}-text`}
              aria-label="Outro nome"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${idPrefix}-error` : undefined}
              className="min-w-0 flex-1"
              value={choice.text}
              maxLength={200}
              onChange={(event) => onChoice({ from: "outro", text: event.target.value })}
            />
          </div>
        </RadioGroup>
        {error && (
          <p id={`${idPrefix}-error`} role="alert" className="m-0 text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
    </li>
  );
}

/** O caso comum, sem sair da tela: nome, forma e uma rubrica. O resto (rateio, associado) fica no formulário completo. */
function QuickCreateForm({
  line,
  categories,
  paymentMethods,
  fullHref,
  pending,
  onCreate,
}: {
  line: OpenLine;
  categories: CategoryItem[];
  paymentMethods: PaymentMethodOption[];
  fullHref: string;
  pending: boolean;
  onCreate: (entry: QuickEntry) => void;
}) {
  const id = useId();
  const [name, setName] = useState(suggestedEntryName(line));
  const [paymentMethodId, setPaymentMethodId] = useState(guessPaymentMethod(line, paymentMethods) ?? "");
  const [categoryId, setCategoryId] = useState("");
  const income = line.amountCents > 0;
  const ready = name.trim().length >= 2 && Boolean(paymentMethodId);
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !pending)
          onCreate({ lineId: line.id, name: name.trim(), paymentMethodId, categoryId: categoryId || undefined });
      }}
    >
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="grid gap-1.5 lg:col-span-2">
          <Label htmlFor={`${id}-name`}>{ENTRY_NAME_LABEL}</Label>
          <Input
            id={`${id}-name`}
            value={name}
            maxLength={200}
            required
            minLength={2}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-method`}>Forma de pagamento</Label>
          <OptionSelect
            id={`${id}-method`}
            value={paymentMethodId}
            onValueChange={setPaymentMethodId}
            options={paymentMethods.filter((m) => m.active).map((m) => ({ value: m.id, label: m.name }))}
            placeholder="Escolha…"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-category`}>Rubrica (opcional)</Label>
          <CategoryPicker
            id={`${id}-category`}
            value={categoryId}
            onChange={setCategoryId}
            categories={categories}
            preferredKind={income ? "receita" : "despesa"}
            usedIds={NO_IDS}
            placeholder="Buscar rubrica"
          />
          <p className="m-0 text-xs text-muted-foreground">
            Sem rubrica, vai para {income ? "1 Receitas" : "2 Despesas"}, para classificar depois.
          </p>
        </div>
      </div>
      <Footer>
        <span className="mr-auto text-xs text-muted-foreground">Data, valor e conta vêm do extrato.</span>
        <Link href={fullHref} className={buttonVariants({ variant: "ghost" })}>
          Abrir formulário completo
        </Link>
        <Button type="submit" disabled={!ready || pending}>
          <IconPlus data-icon="inline-start" aria-hidden /> Criar lançamento
        </Button>
      </Footer>
    </form>
  );
}
const NO_IDS: string[] = [];

function IgnoreForm({ id, pending, onIgnore }: { id: string; pending: boolean; onIgnore: (reason: string) => void }) {
  const [choice, setChoice] = useState<string>(IGNORE_REASONS[0]);
  const [detail, setDetail] = useState("");
  const reason = ignoreReasonText(choice, detail);
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (reason && !pending) onIgnore(reason);
      }}
    >
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-reason`}>Motivo</Label>
          <OptionSelect
            id={`${id}-reason`}
            value={choice}
            onValueChange={(value) => value && setChoice(value)}
            options={[...IGNORE_REASONS, OTHER_REASON].map((value) => ({ value, label: value }))}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-detail`}>{choice === OTHER_REASON ? "Explique" : "Observação (opcional)"}</Label>
          <Input
            id={`${id}-detail`}
            maxLength={150}
            value={detail}
            onChange={(event) => setDetail(event.target.value)}
            required={choice === OTHER_REASON}
          />
        </div>
      </div>
      <Footer>
        <span className="mr-auto text-xs text-muted-foreground">Dá para reabrir depois, em Resolvidas.</span>
        <Button type="submit" disabled={!reason || pending}>
          Ignorar
        </Button>
      </Footer>
    </form>
  );
}

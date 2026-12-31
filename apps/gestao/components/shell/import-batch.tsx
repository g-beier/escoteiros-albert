"use client";

import { Fragment, useMemo, useState, useTransition, type ChangeEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { IconChevronRight, IconDownload, IconFileText, IconFileUpload, IconUpload, IconX } from "@tabler/icons-react";
import { importFiles } from "@/app/(gestao)/importar/actions";
import { Badge } from "@geas/ui/components/badge";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Spinner } from "@geas/ui/components/spinner";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { cn } from "@geas/ui/lib/utils";
import { branchLabels, type ScoutBranch } from "@/lib/associates/model";
import { decodeBytes } from "@/lib/finance/statement-import";
import { FILES, MODULE_NAMES, fileSpec, type FileKind } from "@/lib/import/contract";
import { isExportable, templateCsv } from "@/lib/import/export";
import {
  SUPPORTED_KINDS,
  planBatch,
  planTotals,
  type PlanOptions,
  type PlannedFile,
  type PlannedRow,
  type RowAction,
  type SectionChoice,
} from "@/lib/import/plan";
import { readImportFile, type ReadFile, type RowCorrections } from "@/lib/import/read";
import { unzipSync } from "fflate";
import { ImportCategoryMapping } from "./import-category-mapping";
import { ImportResponsibleMapping } from "./import-responsible-mapping";
import type { ResponsibleChoice } from "@/lib/import/task-responsibles";
import { ImportRowEditor } from "./import-row-editor";
import type { ImportState } from "@/lib/import/state";

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_ZIP_BYTES = 50 * 1024 * 1024;
const VISIBLE = 300;
const ACTION_LABEL: Record<RowAction, string> = { nova: "Nova", atualiza: "Atualiza", igual: "Igual", erro: "Erro" };
const ACTION_ORDER: Record<RowAction, number> = { erro: 0, atualiza: 1, nova: 2, igual: 3 };
type Filter = "mudancas" | "erros" | "todas";

type Loaded = { name: string; text: string; corrections?: RowCorrections };
type Editing = { name: string; line: number };

/** Ordem dos grupos de modelos, como no menu. */
const MODULE_ORDER = ["financeiro", "inventario", "associados", "acoes"] as const;

/** Baixar modelo/dados: botão com área de toque, na cor do módulo. */
const DOWNLOAD = "font-semibold text-primary no-underline";

function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  URL.revokeObjectURL(url);
}

/** Envio de CSVs do contrato (docs/importacao.md): leitura e pré-visualização no navegador; gravação pela action. */
export function ImportBatch({
  state,
  options,
  kinds,
}: {
  state: ImportState;
  options: PlanOptions;
  /** Arquivos que a pessoa pode importar. */
  kinds: FileKind[];
}) {
  const [pending, startTransition] = useTransition();
  const [loaded, setLoaded] = useState<Loaded[]>([]);
  const [categoryChoices, setCategoryChoices] = useState<Record<string, string>>({});
  const [sectionChoices, setSectionChoices] = useState<Record<string, SectionChoice>>({});
  const [responsibleChoices, setResponsibleChoices] = useState<Record<string, ResponsibleChoice>>({});

  const [editing, setEditing] = useState<Editing>();
  const [dragging, setDragging] = useState(false);
  const read = useMemo(
    () =>
      loaded.map((file) => ({
        name: file.name,
        ...readImportFile(file.name, file.text, undefined, file.corrections ?? {}),
      })),
    [loaded],
  );
  const financeFile = kinds.includes("lancamentos")
    ? read.find((item) => item.file?.kind === "lancamentos")?.file
    : undefined;
  const readErrors = read.flatMap((item) => (item.error ? [item.error] : []));
  const notAllowed = read.flatMap((item) => {
    if (!item.file) return [];
    const spec = fileSpec(item.file.kind);
    return kinds.includes(spec.kind)
      ? []
      : [`${item.name}: você não tem as permissões para importar ${spec.file} (${MODULE_NAMES[spec.module]}).`];
  });
  const plan = useMemo(
    () =>
      planBatch(
        read.flatMap((item) => (item.file ? [item.file] : [])),
        state,
        { ...options, sectionChoices, categoryChoices, responsibleChoices },
      ),
    [read, state, options, sectionChoices, categoryChoices, responsibleChoices],
  );
  const blocking = [...readErrors, ...notAllowed, ...plan.errors];
  // linhas novas e alteradas (o payload pode juntar linhas: na vida escoteira, uma entrada por pessoa)
  const toSend = plan.files.some((file) => file.payload.length)
    ? plan.files.reduce(
        (sum, file) => sum + file.rows.filter((row) => row.action === "nova" || row.action === "atualiza").length,
        0,
      )
    : 0;

  async function onFiles(event: ChangeEvent<HTMLInputElement>) {
    const chosen = [...(event.target.files ?? [])];
    event.target.value = "";
    await addFiles(chosen);
  }

  async function addFiles(chosen: File[]) {
    const isZip = (file: File) => /\.zip$/i.test(file.name) || file.type === "application/zip";
    const big = chosen.find((file) => file.size > (isZip(file) ? MAX_ZIP_BYTES : MAX_BYTES));
    if (big) {
      toast.error(`${big.name}: grande demais (máximo ${isZip(big) ? 50 : 20} MB).`);
      return;
    }
    const next: Loaded[] = [];
    for (const file of chosen) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!isZip(file)) {
        next.push({ name: file.name, text: decodeBytes(bytes).text });
        continue;
      }
      let entries: Record<string, Uint8Array>;
      try {
        entries = unzipSync(bytes, {
          filter: (entry) => /\.csv$/i.test(entry.name) && !entry.name.startsWith("__MACOSX/"),
        });
      } catch {
        toast.error(`${file.name}: não foi possível abrir o ZIP.`);
        return;
      }
      for (const [path, content] of Object.entries(entries)) {
        if (content.length > MAX_BYTES) {
          toast.error(`${path}: grande demais (máximo 20 MB).`);
          return;
        }
        next.push({ name: path.split("/").pop() ?? path, text: decodeBytes(content).text });
      }
    }
    if (next.some((file) => file.name === financeFile?.name)) setCategoryChoices({});
    setEditing((current) => (current && next.some((file) => file.name === current.name) ? undefined : current));
    setLoaded((current) => [...current.filter((file) => !next.some((added) => added.name === file.name)), ...next]);
  }

  function clearFiles() {
    setEditing(undefined);
    setLoaded([]);
    setSectionChoices({});
    setCategoryChoices({});
    setResponsibleChoices({});
  }

  function runImport() {
    startTransition(async () => {
      const result = await importFiles(loaded, sectionChoices, categoryChoices, responsibleChoices);
      if (result.error) {
        toast.error(result.error, { duration: 15000 });
        return;
      }
      toast.success(result.success);
      clearFiles();
    });
  }

  const contractFiles = FILES.filter((spec) => kinds.includes(spec.kind));

  return (
    <div className="grid gap-4">
      <SectionCard>
        <SectionHeader
          title="Arquivos"
          description="Envie um ou vários CSVs de uma vez, confira o que muda em cada um e importe. O tipo vem do nome do arquivo (ex.: pessoas.csv) ou do cabeçalho."
        />
        <div className="grid gap-3 p-4">
          <div className="grid gap-1.5">
            <Label htmlFor="import-files">Arquivos CSV</Label>
            <label
              className={cn(
                "flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-input bg-card px-4 py-4 text-center text-sm transition-colors focus-within:ring-2 focus-within:ring-ring hover:bg-muted",
                dragging && "border-primary bg-muted",
              )}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                void addFiles([...event.dataTransfer.files]);
              }}
            >
              <IconFileUpload className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="font-medium">Solte os arquivos aqui ou escolha no computador</span>
              <span className="text-xs text-muted-foreground">CSV (até 20 MB cada) ou o ZIP de “Exportar tudo”</span>
              <input
                id="import-files"
                type="file"
                multiple
                accept=".csv,text/csv,.txt,.zip,application/zip"
                className="sr-only"
                onChange={onFiles}
              />
            </label>
          </div>
          {loaded.length > 0 && (
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {read.map((item) => (
                <li key={item.name}>
                  <Badge variant={item.error ? "destructive" : "secondary"}>
                    <IconFileText data-icon="inline-start" aria-hidden />
                    {item.name}
                    {item.file && item.name !== fileSpec(item.file.kind).file && ` → ${fileSpec(item.file.kind).file}`}
                    <button
                      type="button"
                      className="ml-1 cursor-pointer"
                      aria-label={`Tirar ${item.name}`}
                      onClick={() => {
                        if (editing?.name === item.name) setEditing(undefined);
                        setLoaded((current) => current.filter((file) => file.name !== item.name));
                        if (item.file?.kind === "lancamentos") setCategoryChoices({});
                        if (item.file?.kind === "pessoas" || item.file?.kind === "secoes") setSectionChoices({});
                        if (item.file?.kind === "acoes") setResponsibleChoices({});
                      }}
                    >
                      <IconX className="size-3" />
                    </button>
                  </Badge>
                </li>
              ))}
            </ul>
          )}
          {plan.sectionSuggestions.length > 0 && (
            <fieldset className="grid gap-3 rounded-md border p-3">
              <legend className="px-1 text-sm font-semibold">Seções sugeridas</legend>
              <p className="m-0 text-xs text-muted-foreground">
                Para cada seção nova no CSV, confirme ou edite o nome sugerido, ou escolha uma seção existente do mesmo
                ramo.
              </p>
              {plan.sectionSuggestions.map((section, index) => {
                const choice = sectionChoices[section.key];
                const selectId = `import-section-destination-${index}`;
                const nameId = `import-section-name-${index}`;
                const choose = (value: SectionChoice) =>
                  setSectionChoices((current) => ({ ...current, [section.key]: value }));
                return (
                  <div key={section.key} className="grid gap-2 border-t pt-3 md:grid-cols-3 md:items-end">
                    <div className="grid gap-0.5">
                      <span className="text-xs text-muted-foreground">
                        {branchLabels[section.branch as ScoutBranch]}
                      </span>
                      <span className="text-sm font-medium break-words">{section.name}</span>
                    </div>
                    <div className="grid min-w-0 gap-1.5">
                      <Label htmlFor={selectId}>
                        Destino <span className="sr-only">de {section.name}</span>
                      </Label>
                      <OptionSelect
                        id={selectId}
                        value={choice?.kind === "existing" ? choice.id : "new"}
                        options={[
                          { value: "new", label: "Criar nova seção" },
                          ...section.existing.map(({ id, name }) => ({ value: id, label: name })),
                        ]}
                        disabled={pending}
                        onValueChange={(value) =>
                          choose(
                            value === "new" ? { kind: "new", name: section.name } : { kind: "existing", id: value },
                          )
                        }
                      />
                    </div>
                    {choice?.kind !== "existing" && (
                      <div className="grid gap-1.5">
                        <Label htmlFor={nameId}>
                          Nome da nova seção <span className="sr-only">para {section.name}</span>
                        </Label>
                        <Input
                          id={nameId}
                          value={choice?.name ?? section.name}
                          maxLength={60}
                          disabled={pending}
                          onChange={(event) => choose({ kind: "new", name: event.target.value })}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </fieldset>
          )}
          {financeFile && (
            <ImportCategoryMapping
              file={financeFile}
              categories={state.finance.categories}
              choices={categoryChoices}
              disabled={pending}
              onChange={(key, id) =>
                setCategoryChoices((current) => {
                  if (id) return { ...current, [key]: id };
                  const next = { ...current };
                  delete next[key];
                  return next;
                })
              }
            />
          )}
          {state.tasks && (
            <ImportResponsibleMapping
              forms={plan.responsibles}
              tasks={state.tasks}
              disabled={pending}
              onChange={(key, choice) =>
                setResponsibleChoices((current) => {
                  const next = { ...current };
                  if (choice) next[key] = choice;
                  else delete next[key];
                  return next;
                })
              }
            />
          )}
          {blocking.length > 0 && (
            <ul role="alert" className="m-0 grid gap-1 pl-4 text-xs text-destructive">
              {blocking.map((message, index) => (
                <li key={index}>{message}</li>
              ))}
            </ul>
          )}
          {plan.files.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={runImport} disabled={pending || !!editing || toSend === 0 || blocking.length > 0}>
                {pending ? <Spinner data-icon="inline-start" /> : <IconUpload data-icon="inline-start" />}
                {pending
                  ? "Importando…"
                  : toSend
                    ? `Importar ${toSend} ${toSend === 1 ? "linha" : "linhas"}`
                    : "Nada a importar"}
              </Button>
              <Button variant="ghost" onClick={clearFiles} disabled={pending}>
                Limpar
              </Button>
              <span className="text-xs text-muted-foreground">
                Use Corrigir na prévia para ajustar nomes e parentescos. Linhas com erro ficam de fora.
              </span>
            </div>
          )}
        </div>
      </SectionCard>

      {plan.files.map((file) => {
        const source = read.find((item) => item.file?.kind === file.kind)?.file;
        const corrections = loaded.find((item) => item.name === source?.name)?.corrections;
        return (
          <FilePlan
            key={file.kind}
            file={file}
            source={source}
            corrections={corrections}
            editingLine={editing?.name === source?.name ? editing?.line : undefined}
            canEdit={!pending && !editing && kinds.includes(file.kind)}
            onEdit={(line) => source && setEditing({ name: source.name, line })}
            onCancel={() => setEditing(undefined)}
            onSave={(line, cells) => {
              setLoaded((current) =>
                current.map((item) => {
                  if (item.name !== source?.name) return item;
                  const corrections = { ...item.corrections };
                  if (Object.keys(cells).length) corrections[line] = cells;
                  else delete corrections[line];
                  return { ...item, corrections };
                }),
              );
              setEditing(undefined);
            }}
          />
        );
      })}

      <SectionCard>
        <SectionHeader
          title="Modelos e dados atuais"
          description="O formato de cada arquivo está no contrato: entregue-o junto com a planilha a quem (ou à IA que) for converter. Os dados atuais vêm no mesmo formato, com o id: corrija numa planilha e reimporte. “Exportar tudo” baixa um ZIP com todos os arquivos dos módulos que você vê; enviado aqui, recria os dados (num banco novo, com os mesmos ids). O ZIP traz dados pessoais, e os comentários das Ações são texto livre, que pode citar jovens: guarde-o com cuidado."
        >
          <a
            href="/importar/exportar"
            download
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary no-underline hover:underline"
          >
            <IconDownload className="size-4" aria-hidden /> Exportar tudo (ZIP)
          </a>
          <a
            href="/importar/contrato"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary no-underline hover:underline"
          >
            <IconDownload className="size-4" aria-hidden /> Contrato (.md)
          </a>
        </SectionHeader>
        {MODULE_ORDER.filter((module) => contractFiles.some((spec) => spec.module === module)).map((module) => {
          const files = contractFiles.filter((spec) => spec.module === module);
          return (
            <details key={module} className="group border-b last:border-b-0">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-sm font-semibold hover:bg-muted [&::-webkit-details-marker]:hidden">
                <IconChevronRight
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none"
                  aria-hidden
                />
                {MODULE_NAMES[module]}
                <span className="font-normal text-muted-foreground">
                  {files.length} {files.length === 1 ? "arquivo" : "arquivos"}
                </span>
              </summary>
              <ul className="m-0 grid list-none gap-0 border-t p-0">
                {files.map((spec) => (
                  <li
                    key={spec.kind}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 text-xs last:border-b-0"
                  >
                    <span className="min-w-44 font-semibold">{spec.file}</span>
                    <span className="min-w-0 flex-1 text-muted-foreground">
                      {spec.title}
                      {!SUPPORTED_KINDS.includes(spec.kind) && " · em breve"}
                    </span>
                    <button
                      type="button"
                      aria-label={`Modelo: ${spec.file}`}
                      className={cn(buttonVariants({ variant: "ghost", size: "sm" }), DOWNLOAD)}
                      onClick={() => download(spec.file, templateCsv(spec.kind))}
                    >
                      <IconDownload className="size-4" aria-hidden /> Modelo
                    </button>
                    {isExportable(spec.kind) && (
                      <a
                        href={`/importar/exportar/${spec.kind}`}
                        aria-label={`Dados atuais: ${spec.file}`}
                        className={cn(buttonVariants({ variant: "ghost", size: "sm" }), DOWNLOAD)}
                      >
                        <IconDownload className="size-4" aria-hidden /> Dados atuais
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </SectionCard>
    </div>
  );
}

function FilePlan({
  file,
  source,
  corrections,
  editingLine,
  canEdit,
  onEdit,
  onCancel,
  onSave,
}: {
  file: PlannedFile;
  source?: ReadFile;
  corrections?: RowCorrections;
  editingLine?: number;
  canEdit: boolean;
  onEdit: (line: number) => void;
  onCancel: () => void;
  onSave: (line: number, cells: Record<string, string>) => void;
}) {
  const [filter, setFilter] = useState<Filter>("mudancas");
  const [limit, setLimit] = useState(VISIBLE);
  const originalRows = new Map(source?.rows.map((row) => [row.line, row.editable]));
  const editable = source?.rows.some((row) => row.editable);
  const totals = planTotals(file);
  const spec = fileSpec(file.kind);
  const rows = file.rows
    .filter(
      (row) =>
        row.line === editingLine ||
        filter === "todas" ||
        (filter === "erros"
          ? row.action === "erro"
          : row.action !== "igual" || row.warnings.length > 0 || !!corrections?.[row.line]),
    )
    .sort((a, b) => ACTION_ORDER[a.action] - ACTION_ORDER[b.action] || a.line - b.line);

  return (
    <SectionCard>
      <SectionHeader
        title={`${spec.file} · ${spec.title}`}
        description={
          <>
            <strong className="num">{totals.nova}</strong> {totals.nova === 1 ? "nova" : "novas"} ·{" "}
            <strong className="num">{totals.atualiza}</strong> {totals.atualiza === 1 ? "atualiza" : "atualizam"} ·{" "}
            <strong className="num">{totals.igual}</strong> {totals.igual === 1 ? "igual" : "iguais"}
            {totals.erro > 0 && (
              <>
                {" "}
                · <strong className="num text-destructive">{totals.erro}</strong> com erro
              </>
            )}
          </>
        }
      >
        <ToggleGroup
          value={[filter]}
          onValueChange={(value) => value[0] && setFilter(value[0] as Filter)}
          aria-label={`Linhas de ${spec.file}`}
        >
          <ToggleGroupItem value="mudancas">Mudanças</ToggleGroupItem>
          <ToggleGroupItem value="erros">Erros</ToggleGroupItem>
          <ToggleGroupItem value="todas">Todas</ToggleGroupItem>
        </ToggleGroup>
      </SectionHeader>
      {(file.creations.length > 0 || file.warnings.length > 0) && (
        <div className="grid gap-1 border-b px-4 py-2 text-xs">
          {file.creations.map((message, index) => (
            <p key={`c${index}`} className="m-0 text-primary">
              {message}
            </p>
          ))}
          {file.warnings.map((message, index) => (
            <p key={`w${index}`} className="m-0 text-warning">
              {message}
            </p>
          ))}
        </div>
      )}
      {rows.length === 0 ? (
        <p className="m-0 px-4 py-3 text-xs text-muted-foreground">
          {filter === "erros" ? "Nenhuma linha com erro." : "Nenhuma mudança: tudo já está igual no app."}
        </p>
      ) : (
        <div className="max-h-[60vh] overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-muted text-left">
              <tr>
                <th className="px-2 py-1.5 text-right font-semibold">Linha</th>
                <th className="px-2 py-1.5 font-semibold">Situação</th>
                <th className="px-2 py-1.5 font-semibold">Quem / o quê</th>
                <th className="px-2 py-1.5 font-semibold">Detalhes</th>
                {editable && <th className="px-2 py-1.5 font-semibold">Edição</th>}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, limit).map((row) => {
                const original = originalRows.get(row.line);
                return (
                  <Fragment key={row.line}>
                    <RowView row={row}>
                      {editable && (
                        <td className="px-2 py-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Corrigir linha ${row.line} de ${spec.file}`}
                            aria-expanded={editingLine === row.line}
                            disabled={!canEdit || !original}
                            onClick={() => onEdit(row.line)}
                          >
                            {corrections?.[row.line] ? "Editar correção" : "Corrigir"}
                          </Button>
                        </td>
                      )}
                    </RowView>
                    {editingLine === row.line && original && (
                      <tr className="border-t bg-muted">
                        <td colSpan={5}>
                          <ImportRowEditor
                            kind={file.kind}
                            original={original}
                            correction={corrections?.[row.line]}
                            onSave={(cells) => onSave(row.line, cells)}
                            onCancel={onCancel}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          {rows.length > limit && (
            <div className="flex items-center gap-2 border-t px-2 py-1.5 text-xs text-muted-foreground">
              <span>
                Mostrando {limit} de {rows.length}.
              </span>
              <Button size="sm" variant="ghost" onClick={() => setLimit(limit + VISIBLE)}>
                Mostrar mais
              </Button>
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
}

function RowView({ row, children }: { row: PlannedRow; children?: ReactNode }) {
  return (
    <tr className="border-t align-top">
      <td className="px-2 py-1 text-right num text-muted-foreground">{row.line}</td>
      <td
        className={cn(
          "px-2 py-1 font-semibold whitespace-nowrap",
          row.action === "erro" && "text-destructive",
          row.action === "nova" && "text-primary",
        )}
      >
        {ACTION_LABEL[row.action]}
      </td>
      <td className="px-2 py-1">{row.label}</td>
      <td className="px-2 py-1">
        {row.errors.map((message, index) => (
          <span key={`e${index}`} className="block text-destructive">
            {message}
          </span>
        ))}
        {row.changes.map((change, index) => (
          <span key={`c${index}`} className="block">
            <span className="text-muted-foreground">{change.field}:</span>{" "}
            {change.before && (
              <>
                <s className="text-muted-foreground">{change.before}</s> →{" "}
              </>
            )}
            {change.after || <em className="text-muted-foreground">vazio</em>}
          </span>
        ))}
        {row.warnings.map((message, index) => (
          <span key={`w${index}`} className="block text-warning">
            {message}
          </span>
        ))}
      </td>
      {children}
    </tr>
  );
}

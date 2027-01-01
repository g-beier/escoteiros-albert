"use client";

import { todayInSaoPaulo } from "@/lib/finance/fees";
import { useState } from "react";
import { IconChevronDown, IconDownload } from "@tabler/icons-react";
import { toast } from "sonner";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { isConnectionError } from "@/lib/offline-queue";
import { Button } from "@geas/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@geas/ui/components/dropdown-menu";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { describePeriod, MONTHS, periodBounds, type PeriodPreset } from "@/lib/finance/export/period";
import { CSV_ENCODINGS, type CsvEncoding } from "@/lib/finance/export/csv";
import type { Option } from "@geas/ui/components/option-controls";
import { cn } from "@geas/ui/lib/utils";

type View = "movimentacoes" | "detalhamento";
type PresetKind = PeriodPreset["kind"];
type Mode = "fluxo" | "realizado" | "contabil" | null;
type Format = "xlsx" | "csv";

const monthOptions = MONTHS.map((label, i) => ({ value: String(i + 1), label }));
const viewOptions = [
  { value: "movimentacoes", label: "Movimentações" },
  { value: "detalhamento", label: "Detalhamento" },
];
const formatOptions = [
  { value: "xlsx", label: "Planilha XLSX" },
  { value: "csv", label: "CSV" },
];
const TITLES = {
  fluxo: "Exportar fluxo de caixa",
  realizado: "Exportar Realizado anual",
  contabil: "Exportar para a contabilidade",
} as const;
const DESCRIPTIONS = {
  fluxo: "Todos os lançamentos do período, sem os demais filtros da lista. As datas-limite estão incluídas.",
  realizado: "Planilha com receitas e despesas por rubrica, mês a mês, com totais por grupo.",
  contabil:
    "CSV em partida dobrada, uma linha por rateio: débito e crédito pelas contas contábeis da rubrica e da conta, histórico e ID OFX. Toda rubrica usada precisa ter conta contábil.",
} as const;

/** Falha com texto nosso, para mostrar como está. */
class DownloadError extends Error {}

/** Baixa o arquivo da rota; em caso de erro, mostra a mensagem da rota em um toast. */
async function download(url: string) {
  const response = await fetch(url);
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new DownloadError(body?.error ?? "Não foi possível gerar o arquivo.");
  }
  // sem sessão, o proxy redireciona para /login e a resposta vira HTML
  if (response.redirected || !/attachment/.test(response.headers.get("Content-Disposition") ?? "")) {
    throw new DownloadError("Sessão expirada. Entre novamente para exportar.");
  }
  const filename =
    /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "exportacao.xlsx";
  const href = URL.createObjectURL(await response.blob());
  const link = Object.assign(document.createElement("a"), { href, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
  return filename;
}

export function ExportMenu({
  view,
  from,
  to,
  years,
  accounts = [],
}: {
  view: View;
  from?: string;
  to?: string;
  years: number[];
  accounts?: Option[];
}) {
  // dia em São Paulo: o servidor roda em UTC e, à noite, já está no dia (e no ano) seguinte
  const today = todayInSaoPaulo();
  const currentYear = today.slice(0, 4);
  const yearOptions = years.map((y) => ({ value: String(y), label: String(y) }));
  const [mode, setMode] = useState<Mode>(null);
  const [flowView, setFlowView] = useState<View>(view);
  const [preset, setPreset] = useState<PresetKind>(from || to ? "personalizado" : "mes");
  const [month, setMonth] = useState(String(Number(today.slice(5, 7))));
  const [year, setYear] = useState(currentYear);
  const [customFrom, setCustomFrom] = useState(from ?? `${currentYear}-01-01`);
  const [customTo, setCustomTo] = useState(to ?? today);
  const [pending, setPending] = useState(false);
  const [format, setFormat] = useState<Format>("xlsx");
  const [encoding, setEncoding] = useState<CsvEncoding>("windows-1252");
  const [accountId, setAccountId] = useState("");

  const period = periodBounds(
    preset === "mes"
      ? { kind: "mes", year: Number(year), month: Number(month) }
      : preset === "ano"
        ? { kind: "ano", year: Number(year) }
        : { kind: "personalizado", from: customFrom, to: customTo },
  );

  function open(next: Mode) {
    setFlowView(view);
    setMode(next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    let url: string | null = null;
    if (mode === "realizado") url = `/financeiro/exportar/realizado?ano=${year}`;
    else if (period && mode === "fluxo") {
      const query = new URLSearchParams({ visao: flowView, de: period.from, ate: period.to });
      if (format === "csv") {
        query.set("formato", "csv");
        query.set("codificacao", "utf-8");
      }
      url = `/financeiro/exportar/fluxo?${query}`;
    } else if (period && mode === "contabil") {
      const query = new URLSearchParams({ de: period.from, ate: period.to, codificacao: encoding });
      if (accountId) query.set("conta", accountId);
      url = `/financeiro/exportar/contabil?${query}`;
    }
    if (!url) return;
    setPending(true);
    try {
      const filename = await download(url);
      toast.success(`${filename} baixado.`);
      setMode(null);
    } catch (error) {
      const text =
        error instanceof DownloadError
          ? error.message
          : isConnectionError(error)
            ? "Sem conexão. Tente de novo quando o sinal voltar."
            : "Não foi possível gerar o arquivo.";
      toast.error(text, { duration: 10_000 });
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" size="lg">
              <IconDownload data-icon="inline-start" /> Exportar <IconChevronDown data-icon="inline-end" />
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => open("fluxo")}>Fluxo de caixa…</DropdownMenuItem>
            <DropdownMenuItem onClick={() => open("realizado")}>Realizado anual…</DropdownMenuItem>
            <DropdownMenuItem onClick={() => open("contabil")}>Contabilidade (CSV)…</DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={mode !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setMode(null);
        }}
      >
        <DialogContent>
          <form onSubmit={submit} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{mode && TITLES[mode]}</DialogTitle>
              <DialogDescription>{mode && DESCRIPTIONS[mode]}</DialogDescription>
            </DialogHeader>

            {mode === "fluxo" && (
              <div className="grid items-start gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="export-view">Visão</Label>
                  <OptionSelect
                    id="export-view"
                    value={flowView}
                    onValueChange={(v) => setFlowView(v as View)}
                    options={viewOptions}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="export-format">Formato</Label>
                  <OptionSelect
                    id="export-format"
                    value={format}
                    onValueChange={(v) => setFormat(v as Format)}
                    options={formatOptions}
                  />
                </div>
              </div>
            )}
            {mode === "contabil" && (
              <div className="grid items-start gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="export-account">Conta</Label>
                  <OptionSelect
                    id="export-account"
                    value={accountId}
                    onValueChange={setAccountId}
                    emptyLabel="Todas as contas"
                    options={accounts}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="export-encoding">Codificação</Label>
                  <OptionSelect
                    id="export-encoding"
                    value={encoding}
                    onValueChange={(v) => setEncoding(v as CsvEncoding)}
                    options={CSV_ENCODINGS}
                  />
                </div>
              </div>
            )}
            {(mode === "fluxo" || mode === "contabil") && (
              <>
                <ToggleGroup
                  variant="pill"
                  aria-label="Período"
                  value={[preset]}
                  onValueChange={(next) => {
                    if (next[0]) setPreset(next[0] as PresetKind);
                  }}
                  className="gap-0 rounded-full bg-secondary p-0.5"
                >
                  {(
                    [
                      ["mes", "Mês"],
                      ["ano", "Ano"],
                      ["personalizado", "Personalizado"],
                    ] as const
                  ).map(([value, label]) => (
                    <ToggleGroupItem key={value} value={value}>
                      {label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                {preset === "mes" && (
                  <div className="grid items-start gap-3 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                      <Label htmlFor="export-month">Mês</Label>
                      <OptionSelect id="export-month" value={month} onValueChange={setMonth} options={monthOptions} />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="export-year">Ano</Label>
                      <OptionSelect id="export-year" value={year} onValueChange={setYear} options={yearOptions} />
                    </div>
                  </div>
                )}
                {preset === "ano" && (
                  <div className="grid gap-1.5">
                    <Label htmlFor="export-year">Ano</Label>
                    <OptionSelect id="export-year" value={year} onValueChange={setYear} options={yearOptions} />
                  </div>
                )}
                {preset === "personalizado" && (
                  <div className="grid items-start gap-3 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                      <Label htmlFor="export-from">De</Label>
                      <Input
                        id="export-from"
                        type="date"
                        value={customFrom}
                        onChange={(e) => setCustomFrom(e.target.value)}
                        required
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="export-to">Até (inclusive)</Label>
                      <Input
                        id="export-to"
                        type="date"
                        value={customTo}
                        onChange={(e) => setCustomTo(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                )}
                <p className={cn("text-xs", period ? "text-muted-foreground" : "text-destructive")}>
                  {period
                    ? `Período: ${describePeriod(period)}`
                    : "Informe um período válido: a data inicial não pode ser depois da final."}
                </p>
              </>
            )}

            {mode === "realizado" && (
              <div className="grid gap-1.5">
                <Label htmlFor="export-realized-year">Ano</Label>
                <OptionSelect id="export-realized-year" value={year} onValueChange={setYear} options={yearOptions} />
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMode(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={pending || (mode !== "realizado" && !period)}>
                <IconDownload data-icon="inline-start" />{" "}
                {pending
                  ? "Gerando…"
                  : mode === "realizado" || (mode === "fluxo" && format === "xlsx")
                    ? "Baixar planilha"
                    : "Baixar CSV"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

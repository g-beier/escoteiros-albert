import { useState } from "react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { FILL_COLOR_HEX, FILL_COLOR_LABELS, FILL_COLORS, PERSON_COLOR_HEX } from "@geas/ui/lib/fill-colors";
import { personBar } from "@geas/ui/lib/person-bar";
import { upperCaseName } from "@geas/ui/lib/text";
import { cn } from "@geas/ui/lib/utils";
import { distance, seen, VISIONS, type Vision } from "./color-math";

// Bancada da paleta de pessoas e eventos: cada cor nos usos reais e a mais parecida com ela. Trocar um código aqui só
// muda esta página; para valer no app, muda-se lib/fill-colors.ts.

type ColorKey = keyof typeof FILL_COLOR_HEX | keyof typeof PERSON_COLOR_HEX;
type Swatch = { key: string; label: string; use: string; hex: string };

/** Quem usa cada cor (regras em apps/gestao/lib/associates/reports.ts). */
const USES: Record<ColorKey, string> = {
  amarelo: "Lobinho",
  verde: "Escoteiro",
  grena: "Sênior",
  vermelho: "Pioneiro",
  azul: "Diretor nomeado",
  lilas: "Honorífico; mix da Formação",
  areia: "Outros adultos",
  laranja: "Filhote",
  cinza: "Faixas de título",
  azulForte: "Diretor eleito",
  azulClaro: "Comissão fiscal",
};
const PERSON_LABELS: Record<keyof typeof PERSON_COLOR_HEX, string> = {
  azulForte: "Azul forte",
  azulClaro: "Azul claro",
};

const SELECTABLE: Swatch[] = FILL_COLORS.map((key) => ({
  key,
  label: FILL_COLOR_LABELS[key],
  use: USES[key],
  hex: FILL_COLOR_HEX[key],
}));
const PERSON_ONLY: Swatch[] = (Object.keys(PERSON_COLOR_HEX) as (keyof typeof PERSON_COLOR_HEX)[]).map((key) => ({
  key,
  label: PERSON_LABELS[key],
  use: USES[key],
  hex: PERSON_COLOR_HEX[key],
}));
const CANDIDATES: Swatch[] = [
  { key: "turquesa", label: "Turquesa", use: "", hex: "#8FDDD6" },
  { key: "indigo", label: "Índigo", use: "", hex: "#A9A9F0" },
  { key: "ambar", label: "Âmbar", use: "", hex: "#F5C84B" },
  { key: "oliva", label: "Oliva", use: "", hex: "#C9D67A" },
  { key: "rosa", label: "Rosa", use: "", hex: "#FFB8DE" },
];
const GROUPS = [
  { title: "Para escolher", note: "eventos, áreas, linha Grupo e divisões", rows: SELECTABLE },
  { title: "Só de pessoas", note: "fora do seletor", rows: PERSON_ONLY },
  { title: "Candidatas", note: "fora do app", rows: CANDIDATES },
];
const OFFICIAL = [...SELECTABLE, ...PERSON_ONLY];

const PEOPLE: { name: string; detail: string; color: ColorKey | null }[] = [
  { name: "Nina Exemplo", detail: "Filhotes", color: "laranja" },
  { name: "Ana Exemplo", detail: "Alcateia", color: "amarelo" },
  { name: "Otto Exemplo", detail: "Pai de Ana", color: null },
  { name: "Caio Exemplo", detail: "Tropa Escoteira", color: "verde" },
  { name: "Duda Exemplo", detail: "Tropa Sênior", color: "grena" },
  { name: "Enzo Exemplo", detail: "Clã Pioneiro", color: "vermelho" },
  { name: "Gina Exemplo", detail: "Diretora eleita", color: "azulForte" },
  { name: "Hugo Exemplo", detail: "Diretor nomeado", color: "azul" },
  { name: "Iara Exemplo", detail: "Comissão fiscal", color: "azulClaro" },
  { name: "João Exemplo", detail: "Honorífico", color: "lilas" },
  { name: "Lia Exemplo", detail: "Colaboradora", color: "areia" },
];

/** Abaixo disso, duas cores se confundem fácil (corte prático, não uma norma). */
const TOO_CLOSE = 6;

export function PaletteLab() {
  const [vision, setVision] = useState<Vision>("comum");
  const [edited, setEdited] = useState<Record<string, string>>({});
  const hexOf = (swatch: Swatch) => edited[swatch.key] ?? swatch.hex;
  const show = (swatch: Swatch) => seen(hexOf(swatch), vision);
  const nearest = (swatch: Swatch) =>
    OFFICIAL.filter((other) => other.key !== swatch.key)
      .map((other) => ({ other, gap: distance(hexOf(swatch), hexOf(other), vision) }))
      .sort((a, b) => a.gap - b.gap)[0]!;
  const personColor = (key: ColorKey | null) => {
    const swatch = OFFICIAL.find((s) => s.key === key);
    return swatch ? show(swatch) : null;
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          aria-label="Simular visão"
          className="flex-wrap"
          value={[vision]}
          onValueChange={(next) => next[0] && setVision(next[0] as Vision)}
        >
          {(Object.keys(VISIONS) as Vision[]).map((key) => (
            <ToggleGroupItem key={key} value={key} variant="outline">
              {VISIONS[key].label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {Object.keys(edited).length > 0 && (
          <Button variant="ghost" onClick={() => setEdited({})}>
            Voltar às cores do pacote
          </Button>
        )}
      </div>

      <div className="overflow-x-auto surface">
        <Table className="min-w-[56rem]">
          <TableHeader>
            <TableRow>
              <TableHead>Cor</TableHead>
              <TableHead>Código</TableHead>
              <TableHead>Preparação e evento</TableHead>
              <TableHead>Já passou</TableHead>
              <TableHead>Marcas</TableHead>
              <TableHead>Bolinha</TableHead>
              <TableHead>Mais parecida</TableHead>
            </TableRow>
          </TableHeader>
          {GROUPS.map((group) => (
            <TableBody key={group.title}>
              <TableRow className="bg-muted hover:bg-muted">
                <th scope="rowgroup" colSpan={7} className="px-3 py-1.5 text-left text-xs normal-case">
                  <span className="font-semibold text-foreground">{group.title}</span>{" "}
                  <span className="font-normal text-muted-foreground">{group.note}</span>
                </th>
              </TableRow>
              {group.rows.map((swatch) => {
                const fill = show(swatch);
                const { other, gap } = nearest(swatch);
                return (
                  <TableRow key={swatch.key}>
                    <TableCell>
                      <span className="block font-medium">{swatch.label}</span>
                      {swatch.use && <span className="block text-xs text-muted-foreground">{swatch.use}</span>}
                    </TableCell>
                    <TableCell>
                      <HexField
                        key={hexOf(swatch)}
                        label={swatch.label}
                        hex={hexOf(swatch)}
                        onChange={(hex) => setEdited((all) => ({ ...all, [swatch.key]: hex }))}
                      />
                    </TableCell>
                    <TableCell>
                      <span
                        className="flex w-48 items-center justify-between rounded-md"
                        style={{ background: `${fill}59` }}
                      >
                        <span className="px-2 text-xs">DME</span>
                        <EventBar fill={fill}>20 - Bivaque</EventBar>
                      </span>
                    </TableCell>
                    <TableCell>
                      <EventBar fill={fill} className="line-through opacity-60">
                        6 - Indaba
                      </EventBar>
                    </TableCell>
                    <TableCell>
                      <span className="flex gap-px text-xs font-semibold">
                        {["OK", "4.4", "NÃO"].map((mark) => (
                          <span
                            key={mark}
                            className={cn("px-2 py-1", mark === "NÃO" && "text-destructive")}
                            style={{ background: fill }}
                          >
                            {mark}
                          </span>
                        ))}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        <span
                          className="size-6 rounded-full border border-foreground/15"
                          style={{ background: fill }}
                        />
                        <span className="size-2.5 rounded-full" style={{ background: fill }} />
                      </span>
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn("flex items-center gap-1.5", gap < TOO_CLOSE && "font-semibold text-destructive")}
                      >
                        <span className="size-4 rounded-sm" style={{ background: show(other) }} />
                        {other.label} <span className="num">{gap.toFixed(1).replace(".", ",")}</span>
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          ))}
        </Table>
      </div>
      <p className="m-0 max-w-prose text-sm text-muted-foreground">
        O número é a distância percebida (OKLab × 100) até a cor mais próxima do app. Abaixo de {TOO_CLOSE}, em
        vermelho, as duas se confundem fácil. A simulação de daltonismo é aproximada.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <People title="Barra ao lado do nome (telas)" colorOf={personColor} bar />
        <People title="Nome pintado (PDFs)" colorOf={personColor} />
      </div>
    </div>
  );
}

function EventBar({ fill, className, children }: { fill: string; className?: string; children: string }) {
  return (
    <span
      className={cn("inline-flex h-7 items-center rounded-md px-2 text-xs font-semibold whitespace-nowrap", className)}
      style={{ background: fill }}
    >
      {children}
    </span>
  );
}

function HexField({ label, hex, onChange }: { label: string; hex: string; onChange: (hex: string) => void }) {
  const [text, setText] = useState(hex);
  const typed = `#${text.replace(/^#/, "")}`.toUpperCase();
  const valid = /^#[0-9A-F]{6}$/.test(typed);
  const commit = () => (valid ? typed !== hex && onChange(typed) : setText(hex));
  return (
    <span className="flex items-center gap-1.5">
      <input
        type="color"
        aria-label={`Amostra: ${label}`}
        value={hex}
        onChange={(event) => onChange(event.target.value.toUpperCase())}
        className="size-7 shrink-0 cursor-pointer rounded-md border border-input bg-card p-0.5"
      />
      <Input
        aria-label={`Código: ${label}`}
        className="w-22 num"
        value={text}
        aria-invalid={!valid || undefined}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => event.key === "Enter" && commit()}
      />
    </span>
  );
}

function People({
  title,
  colorOf,
  bar = false,
}: {
  title: string;
  colorOf: (key: ColorKey | null) => string | null;
  bar?: boolean;
}) {
  return (
    <div>
      <h3 className="m-0 mb-2 text-sm font-semibold">{title}</h3>
      <ul className="m-0 list-none overflow-hidden surface p-0">
        {PEOPLE.map(({ name, detail, color }) => {
          const side = bar ? personBar(colorOf(color)) : {};
          return (
            <li
              key={name}
              className={cn("border-b px-4 py-1 last:border-b-0", side.className)}
              style={bar ? side.style : { background: colorOf(color) ?? undefined }}
            >
              <span className="block text-sm leading-tight font-medium">{upperCaseName(name)}</span>
              <span className={cn("block text-xs", bar ? "text-muted-foreground" : "text-foreground")}>{detail}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

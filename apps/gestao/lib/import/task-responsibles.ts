// Responsáveis de acoes.csv: a coluna é quebrada em pedaços ("Presidente, DRI e chefias de seção – Alcateia" →
// Presidente, DRI, Alcateia; "Giba e Gustav" → Giba, Gustav). Cada pedaço é a seção de serviço, "a definir", uma área ou
// um adulto com esse nome; o que o app não reconhece passa pela conciliação da prévia, um pedaço por vez: a escolha de
// quem importa, senão o vínculo guardado no grupo, senão uma sugestão (nome parecido, ou criar a área de uma sigla).
// Sem nada disso, a linha fica com erro até vincular. Um vínculo vale para todas as linhas com o mesmo pedaço.

import type { StateTasks } from "@/lib/import/state";
import { nameKey } from "@/lib/import/values";
import { SERVICE_LABEL, SERVICE_REF, personShortName } from "@/lib/tasks/model";

/** Prefixo da ref "criar a área" (`n:DP`): a área é criada no lote, com a sigla como nome e sem membros. */
export const NEW_AREA_PREFIX = "n:";

/** O que quem importa escolheu para um pedaço: refs (`r:`, `a:`, `s:servico`, `n:<sigla>`) e/ou "a definir". */
export type ResponsibleChoice = { refs: string[]; pending: boolean };

/** Como cada pedaço distinto da coluna foi resolvido (lista da prévia). */
export type ResponsibleForm = {
  key: string;
  source: string;
  /** Linhas de acoes.csv que usam o pedaço. */
  lines: number[];
  status: "escolhido" | "salvo" | "sugerido" | "sem-vinculo";
  refs: string[];
  pending: boolean;
  /** Vínculo guardado antes (para mostrar "salvo antes" e saber se mudou). */
  saved: ResponsibleChoice | null;
  /** Sem vínculo salvo nem sugestão, antes de qualquer escolha: a ordem da lista usa isto, e não `status`, para a
   * linha não mudar de lugar enquanto se escolhe. */
  unlinked: boolean;
};

/** Linha do arquivo `acoes-responsaveis` do lote: vínculos novos ou alterados, gravados junto com as ações. */
export type ResponsibleAliasRow = {
  source_key: string;
  source: string;
  refs: ({ area_id: string } | { associate_id: string } | { service: true } | { new_area: string })[];
  pending: boolean;
};

/**
 * Ordem dos arquivos enviados a `import_batch`: a do plano, com os vínculos de responsáveis escolhidos na prévia logo
 * antes de `acoes`. Eles citam adultos e áreas que podem chegar no mesmo envio (carga completa num banco vazio), então
 * não podem ir antes de `pessoas`, `funcoes` e `acoes-areas`.
 */
export function batchPayload(
  files: readonly { kind: string; payload: unknown[] }[],
  aliases: readonly ResponsibleAliasRow[],
): { kind: string; rows: unknown[] }[] {
  const payload = files.filter((file) => file.payload.length).map((file) => ({ kind: file.kind, rows: file.payload }));
  if (!aliases.length) return payload;
  const at = payload.findIndex((file) => file.kind === "acoes");
  payload.splice(at < 0 ? payload.length : at, 0, { kind: "acoes-responsaveis", rows: [...aliases] });
  return payload;
}

const SERVICE_WORDS = new Set(
  ["seção de serviço", "secao de servico", "{serviço}", "{servico}", "serviço", "chefia da seção de serviço"].map(
    nameKey,
  ),
);
const PENDING_WORDS = new Set(["a definir", "a confirmar", "?"].map(nameKey));

/** Texto de responsável com `{SERVIÇO}` (ex.: "Chefia da seção de serviço – {SERVIÇO}") = a seção de serviço. */
const isService = (text: string) => /\{servi[cç]o\}/i.test(text) || SERVICE_WORDS.has(nameKey(text));

/** Área ou adulto com exatamente este nome (sigla/nome da área, apelido/nome do adulto). */
function direct(state: StateTasks, text: string): { ref?: string; ambiguous?: number } {
  const key = nameKey(text);
  if (!key) return {};
  const areas = state.areas.filter((a) => nameKey(a.short) === key || nameKey(a.name) === key);
  if (areas.length === 1) return { ref: `r:${areas[0].id}` };
  const adults = state.adults.filter((a) => (a.nickname && nameKey(a.nickname) === key) || nameKey(a.name) === key);
  if (adults.length === 1) return { ref: `a:${adults[0].id}` };
  return adults.length > 1 ? { ambiguous: adults.length } : {};
}

// Palavras que não são responsáveis ("jovens" faz a ação com eles; "pares" = os próprios) e papéis que só ligam um
// responsável ao texto ("com apoio da DF" → DF; "coordenação da DME" → DME).
const NOISE = new Set(["jovens", "os jovens", "pares", "dos pares"].map(nameKey));
const ROLE = /\b(?:com\s+)?(?:apoio|coordena[cç][aã]o|participa[cç][aã]o)\s+d[aoe]s?\s+/gi;

/**
 * Pedaços de "Presidente, DRI e chefias de seção – Tropa Escoteira, com apoio da DF" → Presidente, DRI, "chefias de
 * seção – Tropa Escoteira", DF. De cada parte (separada por `;`) só a primeira frase conta.
 */
function pieces(text: string): string[] {
  return text
    .split(";")
    .flatMap((part) =>
      part
        .replace(/\.(\s|$)[\s\S]*/, "")
        .replace(ROLE, ", ")
        .split(/,|\s+e\s+/i),
    )
    .map((p) => p.trim())
    .filter((p) => p && !NOISE.has(nameKey(p)));
}

/**
 * Um pedaço → área ou adulto. "chefias de seção – Alcateia" = a área da Alcateia; "Chefia da Tropa Sênior" = a da Tropa
 * Sênior; "Chefias de seção" = chefias.
 */
function matchPiece(state: StateTasks, piece: string): string | undefined {
  const [head, suffix] = piece.split(/\s+[–—-]\s+/, 2);
  const tries = [
    ...(suffix ? [suffix] : []),
    head,
    head.replace(/ d[ae] se[cç][aã]o$/i, ""),
    head.replace(/^chefias? d[aoe]s? /i, ""),
  ];
  for (const t of tries) {
    const found = direct(state, t);
    if (found.ref) return found.ref;
  }
  return undefined;
}

/** Sigla que pode virar área nova: "DP", "DRI", "APFs". */
const isAcronym = (piece: string) => /^[A-ZÀ-Ý]{2,6}s?$/.test(piece);

/** Sugestão para um pedaço sem nome exato: área ou adulto de nome parecido, ou criar a área de uma sigla. */
function suggestPiece(state: StateTasks, piece: string): string | undefined {
  return matchPiece(state, piece) ?? (isAcronym(piece) ? `${NEW_AREA_PREFIX}${piece}` : undefined);
}

/** Rótulo curto de um ref para a prévia. */
export function responsibleRefLabel(state: StateTasks, ref: string): string {
  if (ref === SERVICE_REF) return SERVICE_LABEL;
  const id = ref.slice(2);
  if (ref.startsWith(NEW_AREA_PREFIX)) return `${id} (área nova)`;
  if (ref.startsWith("r:")) return state.areas.find((a) => a.id === id)?.short ?? "?";
  const adult = state.adults.find((a) => a.id === id);
  return adult ? personShortName(adult.name, adult.nickname) : "?";
}

/** Ref → elemento de `p_responsibles` / dos vínculos guardados. */
export const refPayload = (ref: string): ResponsibleAliasRow["refs"][number] =>
  ref === SERVICE_REF
    ? { service: true }
    : ref.startsWith(NEW_AREA_PREFIX)
      ? { new_area: ref.slice(2) }
      : ref.startsWith(`r:${NEW_AREA_PREFIX}`)
        ? { new_area: ref.slice(4) }
        : ref.startsWith("r:")
          ? { area_id: ref.slice(2) }
          : { associate_id: ref.slice(2) };

/**
 * Resolve a coluna de responsáveis de uma linha. Pedaços diretos (área, adulto, seção de serviço, a definir) não entram
 * na conciliação; os outros são registrados em `forms` (um por pedaço) com a escolha, o vínculo salvo ou a sugestão.
 */
export function resolveResponsibles(input: {
  state: StateTasks;
  text: string;
  line: number;
  choices: Record<string, ResponsibleChoice> | undefined;
  forms: Map<string, ResponsibleForm>;
  errors: string[];
}): { refs: string[]; pending: boolean } {
  const { state, text, line, choices, forms, errors } = input;
  const refs: string[] = [];
  let pending = false;
  const add = (list: string[]) => list.forEach((r) => !refs.includes(r) && refs.push(r));
  for (const piece of pieces(text)) {
    const key = nameKey(piece);
    if (PENDING_WORDS.has(key)) {
      pending = true;
      continue;
    }
    if (isService(piece)) {
      add([SERVICE_REF]);
      continue;
    }
    const found = direct(state, piece);
    if (found.ref) {
      add([found.ref]);
      continue;
    }
    let form = forms.get(key);
    if (!form) {
      const savedAlias = state.aliases.find((a) => a.key === key);
      const saved = savedAlias ? { refs: savedAlias.refs, pending: savedAlias.pending } : null;
      const choice = choices?.[key];
      const suggestion = found.ambiguous ? undefined : suggestPiece(state, piece);
      const unlinked = !saved && !suggestion;
      form =
        choice && (choice.refs.length || choice.pending)
          ? {
              key,
              source: piece,
              lines: [],
              status: "escolhido",
              refs: choice.refs,
              pending: choice.pending,
              saved,
              unlinked,
            }
          : saved
            ? {
                key,
                source: piece,
                lines: [],
                status: "salvo",
                refs: saved.refs,
                pending: saved.pending,
                saved,
                unlinked,
              }
            : suggestion
              ? {
                  key,
                  source: piece,
                  lines: [],
                  status: "sugerido",
                  refs: [suggestion],
                  pending: false,
                  saved,
                  unlinked,
                }
              : { key, source: piece, lines: [], status: "sem-vinculo", refs: [], pending: false, saved, unlinked };
      forms.set(key, form);
    }
    if (!form.lines.includes(line)) form.lines.push(line);
    if (form.status === "sem-vinculo") {
      errors.push(
        found.ambiguous
          ? `há ${found.ambiguous} adultos "${piece}": vincule na lista de responsáveis`
          : `responsável "${piece}" sem vínculo: vincule na lista de responsáveis`,
      );
      continue;
    }
    add(form.refs);
    if (form.pending) pending = true;
  }
  return { refs, pending };
}

/** Vínculos a gravar no lote: os escolhidos ou sugeridos que ainda não estão guardados iguais. */
export function aliasRows(forms: Iterable<ResponsibleForm>): ResponsibleAliasRow[] {
  const same = (a: ResponsibleChoice | null, refs: string[], pending: boolean) =>
    !!a && a.pending === pending && a.refs.length === refs.length && a.refs.every((r, i) => r === refs[i]);
  return [...forms]
    .filter((f) => (f.status === "escolhido" || f.status === "sugerido") && !same(f.saved, f.refs, f.pending))
    .filter((f) => f.refs.length || f.pending)
    .map((f) => ({ source_key: f.key, source: f.source, refs: f.refs.map(refPayload), pending: f.pending }));
}

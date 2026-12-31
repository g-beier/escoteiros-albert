import { titleCasePt } from "@geas/ui/lib/text";
import { personShortName } from "@/lib/tasks/model";

/**
 * Comentários das ações e dos eventos: menções e textos. No banco, a menção é `@[id do associado]`, nunca o nome (quem sai
 * do cadastro some dali também); no campo a pessoa lê e escreve `@Nome`.
 */

/** Limite do que se digita; no banco cabem mais (4.000), porque cada menção gravada leva o id. */
export const COMMENT_MAX = 2000;

export type CommentPerson = {
  id: string;
  /** Como a menção aparece: o nome curto ou, se duas pessoas o dividem, o completo. */
  label: string;
  name: string;
  /** Tem acesso às Ações: aparece nas sugestões da menção. */
  canMention: boolean;
};

export type CommentView = {
  id: string;
  parentId: string | null;
  /** Nulo: autor sem associado ligado ou fora do cadastro. */
  author: string | null;
  mine: boolean;
  /** Nulo: apagado, mantido por causa das respostas. */
  body: string | null;
  createdAt: string;
  editedAt: string | null;
  canDelete: boolean;
  /** Tinha aviso não lido quando a conversa abriu. */
  unread: boolean;
};

/** De quem é a conversa; a ação que acompanha um evento usa a do evento. */
export type CommentTarget = { taskId: string } | { eventId: string };

export type NoticeKind = "mencao" | "resposta" | "minha";
export type Notice = {
  commentId: string;
  kind: NoticeKind;
  read: boolean;
  author: string | null;
  title: string;
  excerpt: string;
  createdAt: string;
  href: string;
};

const NOTICE_TEXT: Record<NoticeKind, string> = {
  mencao: "mencionou você em",
  resposta: "respondeu em",
  minha: "comentou em",
};
export const NO_AUTHOR = "Sem nome";
export const noticeText = (notice: Pick<Notice, "kind" | "author">) =>
  `${notice.author ?? "Alguém"} ${NOTICE_TEXT[notice.kind]}`;

const MENTION = /@\[([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\]/g;
const REMOVED = "@pessoa removida";

/** Nomes das menções: o curto, e o completo para quem divide o curto com outra pessoa. */
export function commentPeople(
  people: { id: string; name: string; nickname: string | null }[],
  canMention: ReadonlySet<string>,
): CommentPerson[] {
  const shorts = people.map((person) => personShortName(person.name, person.nickname));
  const times = new Map<string, number>();
  for (const label of shorts) times.set(label, (times.get(label) ?? 0) + 1);
  return people.map((person, index) => ({
    id: person.id,
    label: times.get(shorts[index]!)! > 1 ? titleCasePt(person.name) : shorts[index]!,
    name: person.name,
    canMention: canMention.has(person.id),
  }));
}

/** O comentário em pedaços de texto e de menção, para a tela. */
export function commentParts(body: string, people: readonly CommentPerson[]): { text: string; mention: boolean }[] {
  const label = new Map(people.map((person) => [person.id, person.label]));
  const parts: { text: string; mention: boolean }[] = [];
  let from = 0;
  for (const hit of body.matchAll(MENTION)) {
    if (hit.index > from) parts.push({ text: body.slice(from, hit.index), mention: false });
    const name = label.get(hit[1]!);
    parts.push({ text: name ? `@${name}` : REMOVED, mention: true });
    from = hit.index + hit[0].length;
  }
  if (from < body.length) parts.push({ text: body.slice(from), mention: false });
  return parts;
}

/** Do banco para o campo e para os avisos: os ids viram nomes. */
export const commentText = (body: string, people: readonly CommentPerson[]) =>
  commentParts(body, people)
    .map((part) => part.text)
    .join("");

/** Do campo para o banco: cada `@Nome` de quem se pode mencionar vira o id. O nome mais comprido ganha ("@Ana Paula"). */
export function commentBody(text: string, people: readonly CommentPerson[]): string {
  const labels = people.filter((person) => person.canMention).sort((a, b) => b.label.length - a.label.length);
  let body = "";
  let rest = text.trim();
  while (rest) {
    const at = rest.indexOf("@");
    if (at < 0) return body + rest;
    // um e-mail (ana@…) não é menção
    const afterWord = /[\p{L}\d]$/u.test(body + rest.slice(0, at));
    const typed = rest.slice(at + 1);
    const person = afterWord
      ? undefined
      : labels.find(
          ({ label }) =>
            typed.slice(0, label.length).toLocaleLowerCase("pt-BR") === label.toLocaleLowerCase("pt-BR") &&
            !/^[\p{L}\d]/u.test(typed.slice(label.length)),
        );
    body += rest.slice(0, at) + (person ? `@[${person.id}]` : "@");
    rest = typed.slice(person ? person.label.length : 0);
  }
  return body;
}

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** A menção que se está digitando antes do cursor (`@an`), e onde ela começa. */
export function mentionQuery(text: string, caret: number): { query: string; from: number } | null {
  const hit = /(?:^|[^\p{L}\d@])@([\p{L}][\p{L} ]{0,30}|)$/u.exec(text.slice(0, caret));
  return hit ? { query: hit[1]!, from: caret - hit[1]!.length - 1 } : null;
}

/** Sugestões da menção: o começo de alguma palavra do nome. */
export function mentionOptions(query: string, people: readonly CommentPerson[], limit = 6): CommentPerson[] {
  const typed = fold(query);
  return people
    .filter(
      (person) =>
        person.canMention &&
        [person.label, person.name].some((name) => ` ${fold(name)}`.includes(` ${typed}`)) &&
        // já escrita por inteiro: a lista sai da frente
        fold(person.label) !== typed.trimEnd(),
    )
    .slice(0, limit);
}

/** Raízes por data, cada uma com as respostas dela. */
export function commentThreads(comments: readonly CommentView[]): { root: CommentView; replies: CommentView[] }[] {
  const replies = Map.groupBy(
    comments.filter((comment) => comment.parentId),
    (comment) => comment.parentId!,
  );
  return comments.filter((comment) => !comment.parentId).map((root) => ({ root, replies: replies.get(root.id) ?? [] }));
}

/** Onde a conversa abre: a página da ação ou, no evento sem acompanhamento, a janela dele em Eventos. */
export const commentHref = (comment: {
  id: string;
  taskId: string | null;
  eventId: string | null;
  year: number;
}): string =>
  comment.taskId
    ? `/acoes/${comment.taskId}#comentario-${comment.id}`
    : `/acoes/eventos?ano=${comment.year}&conversa=${comment.eventId}#comentario-${comment.id}`;

export const commentsLabel = (count: number) => (count === 1 ? "1 comentário" : `${count} comentários`);

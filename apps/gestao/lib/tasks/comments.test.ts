import { describe, expect, it } from "vitest";
import {
  commentBody,
  commentHref,
  commentPeople,
  commentText,
  commentThreads,
  mentionOptions,
  mentionQuery,
  noticeText,
  type CommentView,
} from "@/lib/tasks/comments";

const ANA = "00000000-0000-4000-8000-000000000001";
const ANA_PAULA = "00000000-0000-4000-8000-000000000002";
const JOSE = "00000000-0000-4000-8000-000000000003";
const OUTRO = "00000000-0000-4000-8000-000000000004";
const people = commentPeople(
  [
    { id: ANA, name: "ANA SOUZA", nickname: null },
    { id: ANA_PAULA, name: "Ana Paula Lima", nickname: "Ana Paula" },
    { id: JOSE, name: "José Prado", nickname: null },
    { id: OUTRO, name: "Bia Sem Acesso", nickname: null },
  ],
  new Set([ANA, ANA_PAULA, JOSE]),
);

describe("menções", () => {
  it("do campo para o banco: o nome mais comprido ganha, sem ligar para maiúsculas", () => {
    expect(commentBody(" @Ana e @ana paula, vejam com @José. ", people)).toBe(
      `@[${ANA}] e @[${ANA_PAULA}], vejam com @[${JOSE}].`,
    );
  });
  it("não é menção: e-mail, nome comprido que só começa igual, quem não vê as Ações", () => {
    const text = "ana@Ana.org, @Anabela, @Bia, @ e fim @";
    expect(commentBody(text, people)).toBe(text);
  });
  it("vai e volta", () => {
    const text = "Oi @José,\nfala com @Ana Paula?";
    expect(commentText(commentBody(text, people), people)).toBe(text);
  });
  it("quem saiu do cadastro perde o nome", () => {
    expect(commentText(`Com @[${JOSE}]`, [])).toBe("Com @pessoa removida");
  });
  it("dois com o mesmo nome curto usam o completo", () => {
    const twins = commentPeople(
      [
        { id: ANA, name: "ANA SOUZA", nickname: null },
        { id: JOSE, name: "ANA DE LIMA", nickname: null },
      ],
      new Set([ANA, JOSE]),
    );
    expect(twins.map(({ label }) => label)).toEqual(["Ana Souza", "Ana de Lima"]);
    expect(commentBody("@Ana de Lima", twins)).toBe(`@[${JOSE}]`);
  });
  it("sugere enquanto se digita, sem acento, e sai da frente depois", () => {
    expect(mentionQuery("oi @jo", 6)).toEqual({ query: "jo", from: 3 });
    expect(mentionQuery("ana@jo", 6)).toBeNull();
    expect(mentionQuery("oi @", 4)).toEqual({ query: "", from: 3 });
    expect(mentionOptions("jose p", people).map(({ id }) => id)).toEqual([JOSE]);
    expect(mentionOptions("lim", people).map(({ id }) => id)).toEqual([ANA_PAULA]);
    expect(mentionOptions("José ", people)).toEqual([]);
    expect(mentionOptions("bia", people)).toEqual([]);
  });
});

it("agrupa as respostas, na ordem, sob o comentário inicial", () => {
  const comment = (id: string, parentId: string | null) => ({ id, parentId }) as CommentView;
  expect(
    commentThreads([comment("a", null), comment("b", null), comment("c", "a"), comment("d", "a")]).map(
      ({ root, replies }) => [root.id, replies.map(({ id }) => id)],
    ),
  ).toEqual([
    ["a", ["c", "d"]],
    ["b", []],
  ]);
});

it("o aviso abre a ação ou, sem acompanhamento, a janela do evento", () => {
  expect(commentHref({ id: "c", taskId: "t", eventId: "e", year: 2027 })).toBe("/acoes/t#comentario-c");
  expect(commentHref({ id: "c", taskId: null, eventId: "e", year: 2027 })).toBe(
    "/acoes/eventos?ano=2027&conversa=e#comentario-c",
  );
  expect(noticeText({ kind: "mencao", author: null })).toBe("Alguém mencionou você em");
});

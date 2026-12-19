import { describe, expect, it } from "vitest";
import { listHref, listQuery, registrationBackHref } from "./entries";

describe("listHref", () => {
  it("volta para Movimentações sem filtros", () =>
    expect(listHref(undefined)).toBe("/financeiro/lancamentos/movimentacoes"));
  it("volta para a visão de onde se veio, com os filtros", () => {
    expect(listHref("/financeiro/lancamentos/movimentacoes?conciliado=nao")).toBe(
      "/financeiro/lancamentos/movimentacoes?conciliado=nao",
    );
    expect(listHref("/financeiro/lancamentos/detalhamento?q=lanche&pasta=pendente")).toBe(
      "/financeiro/lancamentos/detalhamento?pasta=pendente&q=lanche",
    );
  });
  it("descarta destinos externos e chaves desconhecidas", () => {
    expect(listHref("//evil.test")).toBe("/financeiro/lancamentos/movimentacoes");
    expect(listHref("https://evil.test/lancamentos/detalhamento")).toBe("/financeiro/lancamentos/movimentacoes");
    expect(listHref("/financeiro/lancamentos/detalhamento/../../x")).toBe("/financeiro/lancamentos/movimentacoes");
    expect(listHref("/financeiro/lancamentos/detalhamento?next=//evil.test&q=ok")).toBe(
      "/financeiro/lancamentos/detalhamento?q=ok",
    );
  });
});

describe("listQuery", () => {
  it("monta a query da lista a partir dos searchParams", () => {
    expect(listQuery({ visao: "detalhamento", q: ["a", "b"], foo: "x", de: "" })).toBe("q=a");
  });
});

describe("registrationBackHref", () => {
  const id = "0b9c2f3e-1d2a-4c5b-8e7f-6a5b4c3d2e1f";
  it("volta para o passo da inscrição", () =>
    expect(registrationBackHref(`/associados/inscricao/${id}?passo=pagamento`)).toBe(
      `/associados/inscricao/${id}?passo=pagamento`,
    ));
  it("sem passo também", () =>
    expect(registrationBackHref(`/associados/inscricao/${id}`)).toBe(`/associados/inscricao/${id}`));
  it("qualquer outra coisa vai para o Início", () => {
    expect(registrationBackHref(undefined)).toBe("/");
    expect(registrationBackHref("https://exemplo.org/associados/inscricao/x")).toBe("/");
    expect(registrationBackHref(`//exemplo.org/associados/inscricao/${id}`)).toBe("/");
    expect(registrationBackHref(`/associados/${id}`)).toBe("/");
  });
});

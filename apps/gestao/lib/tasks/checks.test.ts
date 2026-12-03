import { describe, expect, it } from "vitest";
import { EMPTY_CHECK, describeCheck, parseCheckBase, replayDecision, sameCheck } from "@/lib/tasks/checks";

describe("marca do acompanhamento enviada pela fila", () => {
  const ok = { value: "ok" as const, doneOn: null, note: null };
  const nao = { value: "nao" as const, doneOn: null, note: null };

  it("compara com a observação normalizada como no SQL", () => {
    expect(sameCheck({ value: null, doneOn: "", note: "  " }, null)).toBe(true);
    expect(sameCheck({ value: "ok", note: " foi  feito " }, { value: "ok", note: "foi feito" })).toBe(true);
    expect(sameCheck(ok, nao)).toBe(false);
  });

  it("grava quando ninguém mexeu, aceita o reenvio e recusa o conflito", () => {
    expect(replayDecision(EMPTY_CHECK, ok, null)).toBe("gravar");
    expect(replayDecision(EMPTY_CHECK, ok, ok)).toBe("igual");
    expect(replayDecision(EMPTY_CHECK, ok, nao)).toBe("conflito");
    expect(replayDecision(ok, EMPTY_CHECK, ok)).toBe("gravar");
    expect(replayDecision(ok, EMPTY_CHECK, null)).toBe("igual");
  });

  it("lê o base e descreve a caixa", () => {
    expect(parseCheckBase('{"value":"ok","doneOn":null,"note":""}')).toEqual(ok);
    expect(parseCheckBase("lixo")).toEqual(EMPTY_CHECK);
    expect(describeCheck(null)).toBe("vazia");
    expect(describeCheck({ value: "ok", doneOn: "2027-04-04", note: "chuva" })).toBe("4.4 (“chuva”)");
    expect(describeCheck(nao)).toBe("NÃO");
  });
});

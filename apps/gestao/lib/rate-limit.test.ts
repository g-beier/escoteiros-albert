import { describe, expect, it } from "vitest";
import { clientAddress, createLimiter, isHeavy, isProbe, LIMITS } from "./rate-limit";

describe("createLimiter", () => {
  it("passa até o limite, recusa o excesso e recomeça na janela seguinte", () => {
    const limiter = createLimiter();
    for (let i = 0; i < LIMITS.login; i++) expect(limiter.hit("login", "a", 1000)).toBe(0);
    expect(limiter.hit("login", "a", 31_000)).toBe(30);
    expect(limiter.hit("login", "b", 31_000)).toBe(0);
    expect(limiter.hit("anonymous", "a", 31_000)).toBe(0);
    expect(limiter.hit("login", "a", 61_000)).toBe(0);
  });
  it("não cresce sem limite e descarta as janelas vencidas", () => {
    const limiter = createLimiter(100);
    for (let i = 0; i < 1000; i++) limiter.hit("address", String(i), 1000);
    expect(limiter.size()).toBe(100);
    limiter.hit("address", "novo", 100_000);
    expect(limiter.size()).toBe(1);
  });
});

describe("clientAddress", () => {
  it.each([
    ["203.0.113.7:51234", "203.0.113.7"],
    ["1.1.1.1, 203.0.113.7:51234", "203.0.113.7"],
    ["[2001:db8:0:12::9]:443", "2001:db8:0:12"],
    ["2001:0db8:0000:0012:aaaa:bbbb:cccc:dddd", "2001:db8:0:12"],
    ["2001:db8::1", "2001:db8:0:0"],
    ["::ffff:203.0.113.7", "203.0.113.7"],
    [null, "desconhecido"],
  ])("%s → %s", (header, address) => expect(clientAddress(header)).toBe(address));
});

it("reconhece as rotas que geram arquivo", () => {
  for (const path of [
    "/acoes/relatorios/mes",
    "/financeiro/exportar/fluxo",
    "/importar/exportar",
    "/importar/exportar/x.csv",
  ])
    expect(isHeavy(path)).toBe(true);
  for (const path of ["/importar", "/associados", "/financeiro/comprovantes"]) expect(isHeavy(path)).toBe(false);
});

it("reconhece varredura sem pegar telas do app", () => {
  for (const path of ["/.env", "/backend/.env.local", "/.git/config", "/info.php", "/wp-login", "/dump.sql"])
    expect(isProbe(path)).toBe(true);
  for (const path of [
    "/",
    "/login",
    "/acoes/mes/2026-12",
    "/manifest.webmanifest",
    "/importar/exportar/lancamentos.csv",
  ])
    expect(isProbe(path)).toBe(false);
});

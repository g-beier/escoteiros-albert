// Limite de requisições do proxy.ts, na memória do processo (o App Service roda uma instância só). Segura um robô ou um
// script vindo de um endereço; um ataque distribuído só se segura antes do app (Front Door/WAF).
// Os limites são folgados porque todo mundo na sede sai pelo mesmo IP.

const WINDOW_MS = 60_000;
/** Teto de contadores: cheio, saem os mais antigos (a memória não cresce com IPs ou cookies inventados). */
const MAX_KEYS = 20_000;

/** Requisições por minuto. `anonymous`, `login` e `address` contam por IP; `heavy` (PDF, planilha, ZIP), por sessão. */
export const LIMITS = { address: 1500, anonymous: 200, login: 60, heavy: 30 } as const;
export type LimitName = keyof typeof LIMITS;

type Window = { start: number; count: number };

export function createLimiter(maxKeys = MAX_KEYS) {
  const windows = new Map<string, Window>();
  return {
    /** Conta uma requisição; devolve 0 se ela passa ou em quantos segundos tentar de novo. */
    hit(name: LimitName, who: string, now = Date.now()): number {
      const key = `${name}:${who}`;
      let current = windows.get(key);
      if (!current || now - current.start >= WINDOW_MS) {
        // sai e volta: o Map guarda a ordem de entrada, e os primeiros são sempre as janelas mais antigas
        windows.delete(key);
        for (const [old, { start }] of windows) {
          if (windows.size < maxKeys && now - start < WINDOW_MS) break;
          windows.delete(old);
        }
        current = { start: now, count: 0 };
        windows.set(key, current);
      }
      current.count += 1;
      return current.count <= LIMITS[name] ? 0 : Math.max(1, Math.ceil((current.start + WINDOW_MS - now) / 1000));
    },
    size: () => windows.size,
  };
}

/**
 * IP de quem pede: o último do X-Forwarded-For, que o App Service acrescenta (os anteriores vêm do cliente e podem ser
 * inventados), sem a porta. IPv6 vale pela rede /64: um aparelho só troca de endereço dentro dela à vontade.
 */
export function clientAddress(forwardedFor: string | null): string {
  const last = forwardedFor?.split(",").at(-1)?.trim() ?? "";
  const ip = (/^\[([^\]]+)\]/.exec(last)?.[1] ?? last.replace(/^([\d.]+):\d+$/, "$1")).toLowerCase();
  if (!ip.includes(":")) return ip || "desconhecido";
  const mapped = /^::ffff:([\d.]+)$/.exec(ip);
  if (mapped) return mapped[1]!;
  const [head = "", tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups =
    tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ""))
    .join(":");
}

/** Rotas que geram arquivo: segundos de CPU ou o banco inteiro. */
const HEAVY = [
  /^\/(?:acoes|associados|inventario)\/relatorios\/[^/]+$/,
  /^\/financeiro\/exportar\//,
  /^\/financeiro\/comprovantes\/[0-9a-f-]{36}$/,
  /^\/importar\/exportar(?:\/|$)/,
];
export const isHeavy = (pathname: string) => HEAVY.some((route) => route.test(pathname));

/** Endereços que só robôs procuram (o app não tem PHP nem arquivo com ponto na frente): 404 sem passar pelo Next. */
export const isProbe = (pathname: string) =>
  /\/\.|\.(?:php\d?|aspx?|jsp|cgi|env|sql|bak)(?:\/|$)|^\/(?:wp-|cgi-bin|phpmyadmin)/i.test(pathname);

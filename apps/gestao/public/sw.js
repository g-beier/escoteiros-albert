/*
 * Service worker do GEAS Gestão (app instalável).
 *
 * Guarda, por versão do app (`?v=<build>` no registro; versão nova apaga tudo o que a anterior guardou):
 * - os arquivos do Next (/_next/static, nome com hash), os ícones e a página "Sem conexão" (/offline.html);
 * - as telas do registro rápido em PAGES (menu, lançamento, material novo, associado novo, frequência), para abrirem
 *   sem sinal. São
 *   páginas da pessoa logada, com dados do grupo (formas de pagamento, divisões, famílias, seções): ficam só no
 *   cache deste aparelho, nunca em cache compartilhado, e são apagadas ao sair da conta ou ao abrir o login. Com rede,
 *   sempre a versão do servidor (e a cópia é atualizada); sem rede, a cópia. O app pede para pré-carregar (mensagem
 *   "aquecer", components/shell/service-worker.tsx) no máximo a cada 15 min, junto com os arquivos que cada tela usa.
 * - as páginas de mês do acompanhamento das Ações (/acoes/mes/aaaa-mm): a do mês que /acoes/mes abre hoje
 *   (pré-carregada, com o marcador CURRENT_MONTH para o link do /rapido abrir sem sinal) e as últimas abertas com
 *   sinal, no máximo MAX_MONTHS. Sem sinal, a marca feita nelas vai para a fila.
 * As demais páginas, os dados (RSC, /busca), as Server Actions e os downloads passam direto pela rede. Sem rede, abrir
 * outra página mostra /offline.html, que lista o que espera na fila de envio (lib/offline-queue.ts).
 * Registrado como `/sw.js?modo=dev` (next dev com NEXT_PUBLIC_PWA=on), não guarda telas (sem o servidor, o Turbopack do
 * dev não monta a página: ela abriria sem funcionar) e os arquivos do Next vêm primeiro da rede. Telas sem sinal: só na
 * build de produção (`npm run pwa`).
 */
const PARAMS = new URL(self.location.href).searchParams;
const DEV = PARAMS.get("modo") === "dev";
const VERSION = `geas-${PARAMS.get("v") || "0"}`;
const STATIC_CACHE = `${VERSION}-static`;
const PAGES_CACHE = `${VERSION}-paginas`;
const SHELL = ["/offline.html", "/icons/icon-192.png"];
/** Telas que abrem sem sinal (as que registram pela fila). */
// No dev (`modo=dev`), nenhuma: o carregador do Turbopack precisa do servidor e a tela abriria sem funcionar.
const PAGES = DEV
  ? []
  : ["/rapido", "/rapido/lancamento", "/rapido/inventario/novo", "/rapido/associado", "/rapido/frequencia"];
/** Páginas de mês do acompanhamento das Ações: a do mês atual (pré-carregada) e as últimas abertas com sinal. */
const MONTH = /^\/acoes\/mes\/\d{4}-\d{2}$/;
const MONTH_INDEX = "/acoes/mes";
const MAX_MONTHS = 4;
/** Caminho do mês que `/acoes/mes` abriu no último pré-carregamento (para abrir sem sinal pelo link do /rapido). */
const CURRENT_MONTH = "/__geas-mes-atual";
/** Marca de quando as telas foram pré-carregadas (dentro do cache das páginas: sai junto com elas). */
const WARM_MARK = "/__geas-aquecido";
const WARM_EVERY = 15 * 60 * 1000;
/** Arquivos guardados no máximo (os mais antigos saem primeiro). */
const MAX_STATIC = 400;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => !key.startsWith(`${VERSION}-`)).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

const isStatic = (url) =>
  url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname === "/offline.html";
const pagePath = (url) => url.pathname.replace(/\/+$/, "") || "/";
/** Só a tela "limpa" vai para o cache: sem busca nem confirmação na URL (`origem=app` é a abertura do app). */
const cleanUrl = (url) => [...url.searchParams.keys()].every((key) => key === "origem");
const storable = (response) => response.ok && response.type === "basic" && !response.redirected;

async function trim(cache) {
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_STATIC))) await cache.delete(key);
}

async function keepStatic(request, response) {
  if (!response.ok || response.type !== "basic") return;
  const cache = await caches.open(STATIC_CACHE);
  await cache.put(request, response);
  await trim(cache);
}

/** Arquivos: primeiro o guardado (o nome muda quando o conteúdo muda); no dev, primeiro a rede. */
async function staticAsset(request) {
  if (DEV) {
    try {
      const response = await fetch(request);
      await keepStatic(request, response.clone());
      return response;
    } catch (error) {
      const cached = await caches.match(request, { cacheName: STATIC_CACHE });
      if (cached) return cached;
      throw error;
    }
  }
  const cached = await caches.match(request, { cacheName: STATIC_CACHE });
  if (cached) return cached;
  const response = await fetch(request);
  await keepStatic(request, response.clone());
  return response;
}

const offlineResponse = async () =>
  (await caches.match("/offline.html", { cacheName: STATIC_CACHE })) ??
  new Response("Sem conexão.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });

const isMonth = (path) => !DEV && MONTH.test(path);

/** Guarda uma página de mês (a mais recente vai para o fim) e apaga as mais antigas além de MAX_MONTHS. */
async function keepMonth(path, response) {
  const cache = await caches.open(PAGES_CACHE);
  await cache.delete(path);
  await cache.put(path, response);
  const months = (await cache.keys()).filter((key) => MONTH.test(new URL(key.url).pathname));
  for (const key of months.slice(0, Math.max(0, months.length - MAX_MONTHS))) await cache.delete(key);
}

/** Sem rede, `/acoes/mes` vai para o mês guardado no último pré-carregamento. */
async function currentMonthRedirect() {
  if (DEV) return null;
  const mark = await caches.match(CURRENT_MONTH, { cacheName: PAGES_CACHE });
  if (!mark) return null;
  const path = await mark.text();
  return (await caches.match(path, { cacheName: PAGES_CACHE })) ? Response.redirect(path, 302) : null;
}

/** Páginas: sempre a rede; as do registro rápido e os meses do acompanhamento ficam guardados e abrem sem sinal. */
async function page(request, url) {
  const path = pagePath(url);
  const kept = PAGES.includes(path);
  const month = isMonth(path);
  try {
    const response = await fetch(request);
    if (cleanUrl(url) && storable(response)) {
      if (kept) await (await caches.open(PAGES_CACHE)).put(path, response.clone());
      else if (month) await keepMonth(path, response.clone());
    }
    return response;
  } catch {
    if (kept || month) {
      const cached = await caches.match(path, { cacheName: PAGES_CACHE });
      if (cached) return cached;
    }
    if (path === MONTH_INDEX) {
      const redirect = await currentMonthRedirect();
      if (redirect) return redirect;
    }
    return offlineResponse();
  }
}

/** Caminhos dos arquivos do Next citados numa página ou num CSS (scripts, estilos, fontes). */
const assetsIn = (text) => new Set(text.match(/\/_next\/static\/[^"'\s\\)]+/g) ?? []);

async function warmAssets(paths) {
  const cache = await caches.open(STATIC_CACHE);
  for (const path of paths) {
    if (await cache.match(path)) continue;
    try {
      const response = await fetch(path);
      if (path.endsWith(".css") && response.ok) {
        const css = await response.clone().text();
        await warmAssets([...assetsIn(css)].filter((asset) => asset !== path));
      }
      await keepStatic(path, response);
    } catch {
      return; // sem rede no meio: fica para a próxima
    }
  }
}

/** Pré-carrega as telas do registro rápido (as que a pessoa pode abrir) e os arquivos delas. */
async function warm() {
  const cache = await caches.open(PAGES_CACHE);
  const mark = await cache.match(WARM_MARK);
  if (mark && Date.now() - Number(await mark.text()) < WARM_EVERY) return;
  let stored = 0;
  for (const path of PAGES) {
    let response;
    try {
      response = await fetch(path, { credentials: "same-origin" });
    } catch {
      return;
    }
    if (!storable(response)) {
      // sem acesso (foi para o login ou para outra tela): não fica cópia antiga
      await cache.delete(path);
      continue;
    }
    const html = await response.clone().text();
    await cache.put(path, response);
    stored += 1;
    await warmAssets([...assetsIn(html)]);
  }
  if (!(await warmMonth(cache))) return;
  if (stored) await cache.put(WARM_MARK, new Response(String(Date.now())));
}

/** Pré-carrega o mês que `/acoes/mes` abre hoje; devolve false se a rede caiu no meio. */
async function warmMonth(cache) {
  if (DEV) return true;
  let response;
  try {
    response = await fetch(MONTH_INDEX, { credentials: "same-origin" });
  } catch {
    return false;
  }
  const path = response.redirected ? pagePath(new URL(response.url)) : "";
  if (!response.ok || response.type !== "basic" || !MONTH.test(path) || !cleanUrl(new URL(response.url))) {
    // sem acesso às Ações (foi para Início ou para o login): não fica marcador
    await cache.delete(CURRENT_MONTH);
    return true;
  }
  const html = await response.clone().text();
  // cópia sem a marca de "redirecionada": o navegador recusa servir uma resposta redirecionada a uma navegação
  const { status, statusText, headers } = response;
  await keepMonth(path, new Response(html, { status, statusText, headers }));
  await cache.put(CURRENT_MONTH, new Response(path));
  await warmAssets([...assetsIn(html)]);
  return true;
}

self.addEventListener("message", (event) => {
  if (event.data?.type === "aquecer") event.waitUntil(warm());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Saiu da conta ou a sessão acabou (login, também pela navegação do Next): as telas guardadas eram da pessoa
  if (url.pathname === "/login" || url.pathname.startsWith("/auth/")) {
    event.waitUntil(caches.delete(PAGES_CACHE));
    return;
  }
  if (isStatic(url)) event.respondWith(staticAsset(request));
  else if (request.mode === "navigate") event.respondWith(page(request, url));
  // o resto (dados RSC, /busca, Server Actions, downloads) segue direto para a rede
});

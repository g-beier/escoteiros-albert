import path from "node:path";
import type { NextConfig } from "next";

// Cache de 1 ano: logo e ícones são importados (packages/ui/src/assets, assets/images) e saem em /_next/static com o
// hash no nome, `immutable`. Sobra /favicon.ico, que o navegador pede sozinho num caminho fixo: 1 ano, sem `immutable`
// (trocar o ícone = trocar os dois arquivos). Nada de dados do grupo passa por cache.
const FAVICON_CACHE = [{ key: "Cache-Control", value: "public, max-age=31536000" }];

const HELP_CONTENT = ["./content/ajuda/*/imagens/*.webp", "./content/ajuda/**/*.md", "./content/pops/*.md"];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // versão do app para o service worker (public/sw.js?v=…): cada build guarda as telas e os arquivos em caches novos
  // e apaga os da versão anterior. GIT_SHA quando houver (deploy no Azure); senão, a hora do build.
  env: { NEXT_PUBLIC_BUILD_ID: process.env.GIT_SHA || String(Date.now()) },
  // produção (pacote do App Service, infra/scripts/deploy-app.sh): servidor Node mínimo em .next/standalone. A raiz
  // do monorepo entra no rastreio porque @geas/ui e o node_modules ficam lá; o servidor sai em
  // .next/standalone/apps/gestao/server.js.
  // servidor das imagens da Ajuda (help-images/run.mjs): pasta própria, para conviver com o `npm run dev` aberto
  ...(process.env.HELP_IMAGES && {
    distDir: ".next/help-images",
    typescript: { tsconfigPath: "help-images/tsconfig.json" },
  }),
  output: "standalone",
  outputFileTracingRoot: path.join(__dirname, "../.."),
  // contrato da importação por CSV (/importar/contrato) e os artigos da Ajuda, lidos do disco
  outputFileTracingIncludes: {
    "/importar/contrato": ["./docs/importacao.md"],
    "/ajuda": HELP_CONTENT,
    "/ajuda/**": HELP_CONTENT,
    // a busca do Início acha os artigos pelo título e pelo resumo
    "/busca": HELP_CONTENT,
  },
  allowedDevOrigins: ["192.168.10.127", "127.0.0.1", "11.11.11.183"],
  // vários layouts raiz (um por módulo): o 404 de URL sem rota vem de app/global-not-found.tsx
  // importação por CSV (/importar): os arquivos vão inteiros para a Server Action, que lê e grava no servidor
  experimental: { globalNotFound: true, serverActions: { bodySizeLimit: "32mb" } },
  // rotas de antes da consolidação (app financeiro sem prefixo): favoritos e links antigos continuam valendo
  async redirects() {
    return [
      { source: "/pops", destination: "/ajuda/pops", permanent: true },
      { source: "/pops/:slug", destination: "/ajuda/pops/:slug", permanent: true },
      { source: "/wiki", destination: "/ajuda", permanent: true },
      { source: "/wiki/pops/:slug", destination: "/ajuda/pops/:slug", permanent: true },
      // o cadastro de associados e seções passou para o módulo Associados (antes do redirect genérico abaixo)
      { source: "/financeiro/configuracoes/associados", destination: "/associados", permanent: true },
      { source: "/configuracoes/associados", destination: "/associados", permanent: true },
      // o registro rápido do inventário passou a ser comum aos módulos (/rapido)
      { source: "/inventario/rapido", destination: "/rapido", permanent: true },
      { source: "/acoes/linha-do-tempo", destination: "/acoes/calendario", permanent: true },
      { source: "/acoes/presenca", destination: "/presenca", permanent: true },
      { source: "/acoes/espacos", destination: "/espacos", permanent: true },
      { source: "/acoes/configuracoes/espacos", destination: "/espacos/configuracao", permanent: true },
      // conciliar é a própria tela do Extrato; importar é um passo dela
      { source: "/financeiro/extrato/conciliar", destination: "/financeiro/extrato", permanent: true },
      // a tela Comprovantes e a aba dela nas Configurações se chamavam "recibos" na URL
      { source: "/financeiro/recibos/:path*", destination: "/financeiro/comprovantes/:path*", permanent: true },
      {
        source: "/financeiro/configuracoes/recibos",
        destination: "/financeiro/configuracoes/comprovantes",
        permanent: true,
      },
      { source: "/inventario/rapido/:path*", destination: "/rapido/inventario/:path*", permanent: true },
      {
        source: "/:area(lancamentos|extrato|mensalidades|configuracoes|exportar)/:path*",
        destination: "/financeiro/:area/:path*",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
      { source: "/favicon.ico", headers: FAVICON_CACHE },
      // service worker e manifest: o navegador confere a versão a cada abertura (o sw.js decide o que guarda)
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/offline.html", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default nextConfig;

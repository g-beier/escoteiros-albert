import type { MetadataRoute } from "next";

/**
 * App instalável (PWA): abre em tela cheia no Registro rápido, que é a tela de celular. Só o que é público entra
 * aqui; o service worker (public/sw.js) não guarda páginas nem dados do grupo.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "GEAS Gestão",
    short_name: "GEAS",
    description: "Registro rápido, materiais, associados e financeiro do Grupo Escoteiro Albert Schweitzer",
    lang: "pt-BR",
    start_url: "/rapido?origem=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Lançamento financeiro", short_name: "Lançamento", url: "/rapido/lancamento" },
      { name: "Material novo", short_name: "Material", url: "/rapido/inventario/novo" },
      { name: "Início", url: "/" },
    ],
  };
}

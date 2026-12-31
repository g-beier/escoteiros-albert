import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Suspense, type ReactNode } from "react";
import favicon from "@/assets/images/favicon.png";
import { NavigationProgress } from "@geas/ui/components/navigation-progress";
import { Toaster } from "@geas/ui/components/sonner";
import { ConfirmHost } from "@geas/ui/components/confirm-dialog";
import { SubmitShortcut } from "@geas/ui/components/submit-shortcut";
import { ServiceWorker } from "@/components/shell/service-worker";
import { AppInteractions } from "@/components/shell/app-interactions";

/** Módulo do Gestão: cada um tem o próprio layout raiz, que marca o <html> com a cor de destaque (`theme.css`). */
export type GestaoModule = "gestao" | "financeiro" | "inventario" | "associados" | "acoes";

/** Título da aba do navegador: cada página diz o seu nome (`metadata.title`) e o layout do módulo completa com o dele. */
export function moduleTitle(name: string) {
  return { default: `GEAS ${name}`, template: `%s · GEAS ${name}` };
}

export const baseMetadata: Metadata = {
  title: moduleTitle("Gestão"),
  description: "Gestão financeira, de materiais, de associados e do programa de ações do grupo escoteiro",
  icons: {
    // arquivo importado: a URL leva o hash do conteúdo, então o cache de 1 ano nunca mostra ícone velho
    icon: [{ url: favicon.src, type: "image/png", sizes: "128x128" }],
    shortcut: favicon.src,
    apple: [{ url: "/icons/apple-touch-icon.png", type: "image/png", sizes: "180x180" }],
  },
  robots: { index: false, follow: false },
  // app instalável (app/manifest.ts); no iPhone, o ícone e o nome vêm destas tags
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "GEAS", statusBarStyle: "default" },
};

/**
 * Outfit, a fonte do manual, servida pelo app (antes só era citada pelo nome e caía para Avenir/Inter/Segoe/Roboto
 * em quem não a tinha instalada). Arquivo variável (peso 100–900, cobre os 750/800 do shell), só o subconjunto
 * latino (português inteiro; letras de fora caem na fonte de reserva). Os TTFs estáticos da mesma pasta são dos PDFs.
 * `--font-outfit` alimenta `--geas-font` (shell.css de @geas/ui).
 */
const outfit = localFont({
  src: [{ path: "../../assets/fonts/outfit/Outfit-Variable-latin.woff2", weight: "100 900", style: "normal" }],
  variable: "--font-outfit",
  display: "swap",
  fallback: ["Avenir Next", "Avenir", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
});

/** Cor da barra do navegador e do app instalado: o fundo branco das telas. */
export const baseViewport: Viewport = { themeColor: "#ffffff" };

/**
 * <html> de um layout raiz. Trocar de módulo cruza layouts raiz e recarrega a página inteira (Next), o que
 * mantém `data-app` no <html> e, com ele, a cor certa também nos portais (diálogos, menus, toasts).
 */
export function RootHtml({ module, children }: { module: GestaoModule; children: ReactNode }) {
  return (
    <html lang="pt-BR" data-app={module} className={outfit.variable}>
      <body>
        {/* carregamento entre telas (barra no topo; "Carregando…" quando demora) */}
        <Suspense>
          <NavigationProgress />
        </Suspense>
        {children}
        <Toaster />
        <ConfirmHost />
        <SubmitShortcut />
        <AppInteractions />
        <ServiceWorker />
      </body>
    </html>
  );
}

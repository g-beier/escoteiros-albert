// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />
/// <reference types="vite/client" />
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="./integration/types.d.ts" />

interface Window {
  /** Carrega o Google Analytics; só o aviso de cookies chama, depois do aceite. */
  geasLoadAnalytics?: () => void;
}

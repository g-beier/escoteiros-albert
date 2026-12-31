/**
 * Avisos entre o sininho (cabeçalho) e a conversa aberta, que não se conhecem: um aviso clicado na própria página da ação não
 * navega, então a conversa precisa reler; e a conversa, ao abrir, marca avisos como lidos.
 */
const OPEN = "geas:abrir-comentario";
const READ = "geas:avisos-lidos";

const listen = (name: string) => (run: () => void) => {
  window.addEventListener(name, run);
  return () => window.removeEventListener(name, run);
};
export const onOpenComment = listen(OPEN);
export const onNoticesRead = listen(READ);
export const announceOpenComment = () => window.dispatchEvent(new Event(OPEN));
export const announceNoticesRead = () => window.dispatchEvent(new Event(READ));

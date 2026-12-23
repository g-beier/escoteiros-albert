/**
 * API pública do Gestão (apps/gestao/app/publico/*): só o que os administradores publicaram. O endereço muda com
 * PUBLIC_GESTAO_URL no build; em `astro dev`, o Gestão local.
 */
const GESTAO_URL =
  import.meta.env.PUBLIC_GESTAO_URL ||
  (import.meta.env.DEV ? 'http://localhost:3000' : 'https://app.escoteirosalbert.com.br');

/** Lê `/publico/<nome>`; fora do ar, lento (8 s) ou com erro, devolve nulo e a página mostra o conteúdo reserva. */
export async function lerGestao<T>(nome: string): Promise<T | null> {
  try {
    const response = await fetch(`${GESTAO_URL}/publico/${nome}`, {
      credentials: 'omit',
      signal: AbortSignal.timeout(8000),
    });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

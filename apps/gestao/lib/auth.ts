/** E-mail com formato válido (qualquer domínio: o acesso é pela conta Google desse e-mail, cadastrado em Usuários). */
export function isValidEmail(value: string) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim().toLowerCase());
}

/** Dias sem uso até a sessão vencer (banco em lib/server/auth.ts, cookie em proxy.ts). */
export const SESSION_DAYS = 30;
/** Dias até a sessão vencer mesmo em uso (conferido no banco a cada pedido): depois disso, novo login com o Google. */
export const SESSION_MAX_DAYS = 90;

// Motivos de recusa do login. A URL leva só o código (/login?erro=<código>): texto livre ali deixaria qualquer um montar
// um link do Gestão com a mensagem que quisesse.
export const LOGIN_ERRORS = {
  cancelado: "Login cancelado.",
  expirado: "O login expirou. Tente de novo.",
  "nao-confirmado": "O Google não confirmou o login. Tente de novo.",
  "email-nao-verificado": "A conta Google precisa ter o e-mail verificado.",
  "outra-conta": "Este e-mail já entrou com outra conta Google. Peça ao administrador para refazer o cadastro.",
  "sem-acesso": "Este e-mail não tem acesso ao Gestão. Peça a um administrador do Gestão para cadastrá-lo.",
  "sem-acesso-teste": "Este e-mail não tem acesso ao Gestão.",
  indisponivel: "Não foi possível entrar. Tente de novo.",
} as const;
export type LoginErrorCode = keyof typeof LOGIN_ERRORS;

/** Texto do código; código desconhecido vira a mensagem genérica. */
export function loginErrorText(code: string | undefined): string | null {
  if (!code) return null;
  return Object.hasOwn(LOGIN_ERRORS, code) ? LOGIN_ERRORS[code as LoginErrorCode] : LOGIN_ERRORS.indisponivel;
}

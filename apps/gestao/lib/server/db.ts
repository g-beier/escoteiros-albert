// Camada de dados do Gestão (docs/consolidacao-gestao.md, seção 4): só lib/server/** fala com o banco.
// Quem chama recebe um `Db` opaco (o da sessão, sob RLS, ou o de serviço) e usa as funções por caso de uso de
// lib/server/<módulo>/*.ts; nunca monta consulta. A implementação (Postgres, papéis por transação) fica em lib/server/pg.

declare const brand: unique symbol;

/** Acesso ao banco como o usuário da sessão (RLS) ou como serviço. Opaco fora de lib/server. */
export type Db = { readonly [brand]: "Db" };

/** Erro do banco ou da plataforma, com a mensagem para o usuário (as chaves das funções SQL já traduzidas por lib/db-errors.ts). */
export class DataError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "DataError";
  }
}

/**
 * Texto de uma falha para mostrar na tela: o do `DataError`; de qualquer outra exceção, uma frase geral, com a original só
 * no log. Nunca pôr `error.message` direto numa tela, aviso ou resposta.
 */
export function errorText(error: unknown): string {
  if (error instanceof DataError) return error.message;
  console.error(error);
  return "Não foi possível concluir. Tente de novo em instantes; se continuar, avise um administrador do Gestão.";
}

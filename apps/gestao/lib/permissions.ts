// Permissões por escopo (docs/permissoes.md): cada pessoa tem a própria lista de `escopo:ação`. Puro. O banco tem o mesmo
// catálogo em `public.permissions` (lib/permissions.test.ts compara); quem decide é ele, com `has_permission`.

export type PermissionDefinition = {
  /** Sem elas a permissão não faz sentido: quem tem uma tem de ter as outras. */
  requires?: readonly string[];
  /** Mostra dados de pessoas (nomes, documentos, fichas). */
  personal?: true;
};

export const PERMISSIONS = {
  "financeiro:ver-resumo": {},
  "financeiro:ver-lancamentos": { requires: ["financeiro:ver-resumo"], personal: true },
  "financeiro:lancar": { requires: ["financeiro:ver-lancamentos"] },
  "financeiro:revisar-lancamentos": { requires: ["financeiro:lancar"] },
  "financeiro:editar-em-lote": { requires: ["financeiro:revisar-lancamentos"] },
  "financeiro:configurar": { requires: ["financeiro:ver-resumo"] },
  "extrato:conciliar": { requires: ["financeiro:lancar"], personal: true },
  "recibos:ver": { requires: ["financeiro:ver-resumo"], personal: true },
  "recibos:emitir": { requires: ["recibos:ver", "financeiro:ver-lancamentos"], personal: true },
  "recibos:configurar": { requires: ["recibos:ver"] },
  "mensalidades:ver": { personal: true },
  "mensalidades:editar": { requires: ["mensalidades:ver", "dividas:ver-nomes"], personal: true },
  "mensalidades:configurar": {},
  "dividas:ver": {},
  "dividas:ver-nomes": { requires: ["dividas:ver"], personal: true },
  "dividas:editar": { requires: ["dividas:ver-nomes"], personal: true },
  "associados:ver-lista": { personal: true },
  "associados:ver-fichas": { requires: ["associados:ver-lista"], personal: true },
  "associados:ver-minha-secao": { personal: true },
  "associados:editar-cadastro": { requires: ["associados:ver-fichas"] },
  "associados:movimentar": { requires: ["associados:ver-fichas"] },
  "associados:inscrever": { requires: ["associados:editar-cadastro"] },
  "associados:revisar-cadastro": { requires: ["associados:editar-cadastro"] },
  "associados:editar-vida-escoteira": { requires: ["associados:ver-fichas"] },
  "associados:excluir": { requires: ["associados:revisar-cadastro"] },
  "associados:configurar": { requires: ["associados:ver-lista"] },
  "controle:ver": { requires: ["associados:ver-lista"], personal: true },
  "controle:editar": { requires: ["controle:ver"], personal: true },
  "controle:configurar": { requires: ["controle:ver"] },
  "frequencia:ver": { requires: ["associados:ver-lista"], personal: true },
  "frequencia:lancar": { requires: ["frequencia:ver"] },
  "frequencia:configurar": { requires: ["frequencia:ver"] },
  "formacao:ver": { personal: true },
  "formacao:editar": { requires: ["formacao:ver"] },
  "presenca:responder-por-outros": {},
  "acoes:ver": {},
  "acoes:marcar-minhas": { requires: ["acoes:ver"] },
  "acoes:marcar-todas": { requires: ["acoes:marcar-minhas"] },
  "acoes:criar": { requires: ["acoes:ver"] },
  "acoes:editar-acoes": { requires: ["acoes:criar"] },
  "acoes:editar-eventos": { requires: ["acoes:criar"] },
  "acoes:revisar-acoes": { requires: ["acoes:ver"] },
  "acoes:planejar": { requires: ["acoes:ver"] },
  "acoes:configurar": { requires: ["acoes:ver"] },
  "espacos:reservar-para-todos": {},
  "espacos:confirmar-reservas": {},
  "espacos:configurar": {},
  "inventario:ver": {},
  "inventario:movimentar": { requires: ["inventario:ver"] },
  "inventario:editar-materiais": { requires: ["inventario:movimentar"] },
  "inventario:revisar-movimentacoes": { requires: ["inventario:ver"] },
  "inventario:configurar": { requires: ["inventario:ver"] },
  "lojinha:definir-precos": { requires: ["inventario:ver"] },
  "usuarios:gerenciar": { personal: true },
  "historico:ver": { personal: true },
  "dados:exportar": { personal: true },
  "dados:importar": { requires: ["dados:exportar"] },
  "site:publicar-contas": {},
  "site:publicar-contagem": {},
} as const satisfies Record<string, PermissionDefinition>;

export type Permission = keyof typeof PERMISSIONS;

/** As que já valem sozinhas e a tela de Usuários ajusta por pessoa; as outras ainda vêm do papel em cada módulo. Igual a
 * `public.adjustable_permissions()` (lib/permissions.test.ts compara). */
export const ADJUSTABLE_PERMISSIONS = [
  "financeiro:ver-resumo",
  "financeiro:ver-lancamentos",
  "financeiro:lancar",
  "financeiro:revisar-lancamentos",
  "financeiro:editar-em-lote",
  "financeiro:configurar",
  "extrato:conciliar",
  "recibos:ver",
  "recibos:emitir",
  "recibos:configurar",
  "mensalidades:ver",
  "mensalidades:editar",
  "mensalidades:configurar",
  "dividas:ver",
  "dividas:ver-nomes",
  "dividas:editar",
  "site:publicar-contas",
  "associados:ver-lista",
  "associados:ver-fichas",
  "associados:ver-minha-secao",
  "associados:editar-cadastro",
  "associados:movimentar",
  "associados:inscrever",
  "associados:revisar-cadastro",
  "associados:editar-vida-escoteira",
  "associados:excluir",
  "associados:configurar",
  "controle:ver",
  "controle:editar",
  "controle:configurar",
  "frequencia:ver",
  "frequencia:lancar",
  "frequencia:configurar",
  "formacao:ver",
  "formacao:editar",
  "site:publicar-contagem",
  "presenca:responder-por-outros",
  "acoes:ver",
  "acoes:marcar-minhas",
  "acoes:marcar-todas",
  "acoes:criar",
  "acoes:editar-acoes",
  "acoes:editar-eventos",
  "acoes:revisar-acoes",
  "acoes:planejar",
  "acoes:configurar",
  "espacos:reservar-para-todos",
  "espacos:confirmar-reservas",
  "espacos:configurar",
  "inventario:ver",
  "inventario:movimentar",
  "inventario:editar-materiais",
  "inventario:revisar-movimentacoes",
  "inventario:configurar",
  "lojinha:definir-precos",
  "usuarios:gerenciar",
  "historico:ver",
  "dados:exportar",
  "dados:importar",
] as const satisfies readonly Permission[];
export type AdjustablePermission = (typeof ADJUSTABLE_PERMISSIONS)[number];

export const isAdjustable = (code: string): code is AdjustablePermission =>
  (ADJUSTABLE_PERMISSIONS as readonly string[]).includes(code);

const requiresOf = (code: string): readonly string[] =>
  (PERMISSIONS as Record<string, PermissionDefinition>)[code]?.requires ?? [];

/** A permissão exigida que falta e esta tela não pode dar (vem do papel no módulo); nulo = pode marcar. */
export function missingFromRole(held: ReadonlySet<string>, code: string): string | null {
  for (const needed of requiresOf(code)) {
    if (held.has(needed)) continue;
    if (!isAdjustable(needed)) return needed;
    const deeper = missingFromRole(held, needed);
    if (deeper) return deeper;
  }
  return null;
}

/** Marca ou desmarca: marcar traz as que ela exige; desmarcar leva as que dependem dela. */
export function togglePermission(held: ReadonlySet<string>, code: string, on: boolean): Set<string> {
  let next = new Set(held);
  if (on) {
    next.add(code);
    for (const needed of requiresOf(code)) if (!next.has(needed)) next = togglePermission(next, needed, true);
  } else {
    next.delete(code);
    for (const other of held)
      if (next.has(other) && requiresOf(other).includes(code)) next = togglePermission(next, other, false);
  }
  return next;
}

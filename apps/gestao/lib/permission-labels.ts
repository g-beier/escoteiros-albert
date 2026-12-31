import type { Permission } from "@/lib/permissions";

// Textos das permissões na tela de Usuários, por assunto e na ordem ver › fazer › revisar › configurar.

export type PermissionText = { label: string; help: string };

export const PERMISSION_GROUPS: { title: string; items: Partial<Record<Permission, PermissionText>> }[] = [
  {
    title: "Financeiro",
    items: {
      "financeiro:ver-resumo": { label: "Ver o resumo", help: "Saldos, totais por rubrica e realizado, sem pessoas." },
      "financeiro:ver-lancamentos": { label: "Ver lançamentos", help: "Lançamentos, anexos e movimentações." },
      "financeiro:lancar": { label: "Lançar", help: "Criar, mudar e excluir lançamentos ainda não revisados." },
      "financeiro:revisar-lancamentos": {
        label: "Revisar lançamentos",
        help: "Revisar, excluir revisados e arquivar documentos.",
      },
      "financeiro:editar-em-lote": { label: "Editar em lote", help: "Mudar vários de uma vez, juntar e separar." },
      "financeiro:configurar": { label: "Configurar", help: "Contas, rubricas e formas de pagamento." },
      "extrato:conciliar": {
        label: "Conciliar o extrato",
        help: "Importar OFX, vincular, ignorar e lançar a partir dele.",
      },
      "recibos:ver": { label: "Ver recibos", help: "Recibos emitidos, com o CPF de quem doou." },
      "recibos:emitir": { label: "Emitir recibos", help: "Emitir, cancelar, dispensar e agrupar notas." },
      "recibos:configurar": { label: "Configurar recibos", help: "A assinatura que sai neles." },
    },
  },
  {
    title: "Mensalidades e dívidas",
    items: {
      "mensalidades:ver": {
        label: "Ver mensalidades",
        help: "A situação de cada mês. O nome aparece para quem também vê quem deve.",
      },
      "mensalidades:editar": { label: "Mudar mensalidades", help: "Situação do mês, isenção e valor individual." },
      "mensalidades:configurar": {
        label: "Configurar valores",
        help: "Valor do ano, vencimento e valores do registro.",
      },
      "dividas:ver": { label: "Ver dívidas sem nome", help: "Valores, rubricas e acordos." },
      "dividas:ver-nomes": {
        label: "Ver quem deve",
        help: "O nome da pessoa em cada dívida e na grade de mensalidades.",
      },
      "dividas:editar": { label: "Mudar dívidas", help: "Corrigir, excluir e registrar acordo." },
    },
  },
  {
    title: "Associados",
    items: {
      "associados:ver-lista": { label: "Ver a lista", help: "Nome, ramo, seção, equipe e função." },
      "associados:ver-fichas": {
        label: "Ver as fichas",
        help: "Nascimento, familiares, observações, passagens e vida escoteira.",
      },
      "associados:ver-minha-secao": {
        label: "Ver só a própria seção",
        help: "Lista e fichas dos jovens das seções em que a pessoa atua.",
      },
      "associados:editar-cadastro": { label: "Cadastrar e mudar", help: "Dados, familiares e funções." },
      "associados:movimentar": { label: "Movimentar", help: "Passagem, desligamento e reingresso." },
      "associados:inscrever": { label: "Inscrever", help: "Assistente de inscrição e efetivação." },
      "associados:revisar-cadastro": { label: "Revisar cadastros", help: "Revisar e editar em lote." },
      "associados:editar-vida-escoteira": { label: "Mudar a vida escoteira", help: "Linha do tempo e estrelas." },
      "associados:excluir": { label: "Excluir cadastros", help: "Excluir e restaurar." },
      "associados:configurar": { label: "Configurar", help: "Seções e equipes." },
      "controle:ver": { label: "Ver o Controle de dados", help: "A situação dos itens de cada pessoa." },
      "controle:editar": {
        label: "Marcar o Controle de dados",
        help: "Registrar e excluir a situação dos itens, inclusive os acessos removidos.",
      },
      "controle:configurar": { label: "Configurar o Controle de dados", help: "Itens, validades e instruções." },
    },
  },
  {
    title: "Frequência, formação e presença",
    items: {
      "frequencia:ver": { label: "Ver a frequência", help: "Grades de jovens e adultos." },
      "frequencia:lancar": { label: "Lançar a frequência", help: "Chamada, faltas conferidas e datas." },
      "frequencia:configurar": { label: "Configurar a frequência", help: "Períodos e regras." },
      "formacao:ver": { label: "Ver a formação", help: "Níveis, cursos e previsão dos adultos." },
      "formacao:editar": { label: "Mudar a formação", help: "Necessidades, inscrições e preços." },
      "presenca:responder-por-outros": {
        label: "Responder presença por outros",
        help: "Previsão de presença de qualquer adulto, também em dias que passaram.",
      },
    },
  },
  {
    title: "Ações",
    items: {
      "acoes:ver": { label: "Ver as Ações", help: "Calendário, acompanhamento, relatórios e comentários." },
      "acoes:marcar-minhas": {
        label: "Marcar as próprias",
        help: "As ações e os eventos pelos quais a pessoa responde.",
      },
      "acoes:marcar-todas": { label: "Marcar todas", help: "De qualquer responsável, e se o evento aconteceu." },
      "acoes:criar": {
        label: "Criar",
        help: "Com o ano em rascunho: criar ações e eventos e mudar os que criou ou responde.",
      },
      "acoes:editar-acoes": {
        label: "Mudar qualquer ação",
        help: "Mudar e excluir as de todos e, com o ano aprovado, criar e cancelar.",
      },
      "acoes:editar-eventos": {
        label: "Mudar qualquer evento",
        help: "Mudar e excluir os de todos e, com o ano aprovado, criar, duplicar e cancelar.",
      },
      "acoes:revisar-acoes": {
        label: "Revisar",
        help: "Aprovar, reabrir e encerrar o ano. Sem esta, o que a pessoa grava fica para revisar.",
      },
      "acoes:planejar": {
        label: "Planejar o ano",
        help: "Plano do ano, supersábados, local dos sábados, seção de serviço, indicadores e o Plano de Grupo em rascunho.",
      },
      "acoes:corrigir-plano-de-grupo": {
        label: "Corrigir o Plano de Grupo aprovado",
        help: "Mudar indicadores, diagnóstico e metas depois da aprovação. O que muda fica sinalizado.",
      },
      "acoes:configurar": { label: "Configurar", help: "Áreas, órgãos, cores e ordem." },
    },
  },
  {
    title: "Reserva de espaços",
    items: {
      "espacos:reservar-para-todos": {
        label: "Reservar por qualquer seção",
        help: "Também em sábados que passaram. Sem esta, só pelas próprias seções.",
      },
      "espacos:confirmar-reservas": { label: "Confirmar pedidos", help: "Os pedidos de espaço à Comunidade." },
      "espacos:configurar": { label: "Configurar espaços", help: "Espaços e formulários de pedido." },
    },
  },
  {
    title: "Inventário",
    items: {
      "inventario:ver": { label: "Ver o inventário", help: "Materiais, movimentações e folha de conferência." },
      "inventario:movimentar": { label: "Movimentar", help: "Entradas, retiradas, transferências e baixas." },
      "inventario:editar-materiais": { label: "Cadastrar materiais", help: "Cadastrar e mudar materiais." },
      "inventario:revisar-movimentacoes": {
        label: "Revisar",
        help: "Sem esta, o que a pessoa grava fica para revisar.",
      },
      "inventario:configurar": { label: "Configurar", help: "Divisões, famílias, variações, ordem e junção." },
      "lojinha:definir-precos": { label: "Definir preços da Lojinha", help: "Pôr à venda e mudar o preço." },
    },
  },
  {
    title: "Gestão",
    items: {
      "usuarios:gerenciar": {
        label: "Ajustar permissões",
        help: "Usar esta tela para qualquer pessoa, inclusive para si.",
      },
      "historico:ver": { label: "Ver o histórico", help: "Quem mudou o quê, só nos dados que a pessoa já vê." },
      "dados:exportar": {
        label: "Exportar dados",
        help: "Baixar planilhas do que a pessoa já vê, inclusive com dados de menores.",
      },
      "dados:importar": { label: "Importar dados", help: "Só onde a pessoa também pode revisar e configurar." },
      "site:publicar-contas": { label: "Publicar as contas no site", help: "Contas do ano, em somas." },
      "site:publicar-contagem": { label: "Publicar a contagem no site", help: "Quantos associados o Grupo tem." },
    },
  },
];

export const permissionLabel = (code: string) =>
  PERMISSION_GROUPS.map((group) => group.items[code as Permission]?.label).find(Boolean) ?? code;

/** "Ver só a própria seção" não acrescenta nada a quem vê todos: não conta para "tudo". */
const OPTIONAL: Permission = "associados:ver-minha-secao";

/** O que a pessoa pode, por assunto: "tudo", "só vê" ou quantas das permissões. Assunto sem nenhuma não aparece. */
export function summarizePermissions(codes: readonly string[]): { title: string; text: string }[] {
  const held = new Set(codes);
  return PERMISSION_GROUPS.flatMap(({ title, items }) => {
    const all = Object.keys(items) as Permission[];
    const mine = all.filter((code) => held.has(code));
    if (mine.length === 0) return [];
    if (all.every((code) => held.has(code) || code === OPTIONAL)) return [{ title, text: "tudo" }];
    if (mine.every((code) => code.split(":")[1].startsWith("ver"))) return [{ title, text: "só vê" }];
    return [{ title, text: `${mine.length} de ${all.length}` }];
  });
}

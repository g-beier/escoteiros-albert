import { upperCaseName } from "@geas/ui/lib/text";
import { FILHOTES_ENABLED } from "@/lib/features";
import type { ControlStatus } from "./controls";
import type { ScoutBranch } from "./model";

// Assistente do POP 01 – Inscrição de jovens (content/pops/inscricao-de-jovens.md): passos, falas e itens a assinalar
// de cada fluxo, o que vira pendência e o ramo sugerido pela idade. Puro: a tela e o servidor usam o mesmo catálogo.
// A chave de cada item é o que fica gravado em `associate_enrollments.checks`: nunca renomear uma chave em uso.

export const ENROLLMENT_FLOWS = ["inscricao", "efetivacao"] as const;
export type EnrollmentFlow = (typeof ENROLLMENT_FLOWS)[number];
export const enrollmentFlowLabels: Record<EnrollmentFlow, string> = {
  inscricao: "Inscrição",
  efetivacao: "Registro definitivo",
};

/** O que é cada etapa do POP 01, em uma frase (ficha do jovem, topo do assistente). */
export const enrollmentFlowHints: Record<EnrollmentFlow, string> = {
  inscricao: "Do primeiro contato até o jovem entrar no grupo, com registro provisório (30 dias) ou já definitivo.",
  efetivacao: "Antes de vencer o provisório: continuidade, ficha médica, pagamento, aprovação da Diretoria e acolhida.",
};

/** Modalidade gravada; visitante só orienta (nada no sistema). */
export const ENROLLMENT_MODALITIES = ["provisorio", "definitivo"] as const;
export type EnrollmentModality = (typeof ENROLLMENT_MODALITIES)[number];

export const ENROLLMENT_ORIGINS = ["novo", "transferencia", "retorno"] as const;
export type EnrollmentOrigin = (typeof ENROLLMENT_ORIGINS)[number];
export const enrollmentOriginLabels: Record<EnrollmentOrigin, string> = {
  novo: "Primeiro registro",
  transferencia: "Transferência de outro grupo",
  retorno: "Retorno ao grupo",
};
export const isEnrollmentOrigin = (value: string): value is EnrollmentOrigin =>
  (ENROLLMENT_ORIGINS as readonly string[]).includes(value);

export const ENROLLMENT_OUTCOMES = ["concluida", "desistencia"] as const;
export type EnrollmentOutcome = (typeof ENROLLMENT_OUTCOMES)[number];

/** Quem conduz cada item (POP 01, item 12; DP e APF, só no POP 03). */
export type EnrollmentRole = "DA" | "DME" | "DF" | "DP" | "APF" | "Chefia";
export const enrollmentRoleLabels: Record<EnrollmentRole, string> = {
  DA: "DA",
  DME: "DME",
  DF: "DF",
  DP: "DP",
  APF: "APF",
  Chefia: "Chefia",
};

/** Item de controle (pelo nome, como no Controle de dados) que muda quando o item é assinalado. */
export type ControlLink = { item: string; status: ControlStatus };

/** Campos de data/observação da inscrição que um item pede. */
export type EnrollmentField = "medical_due_on" | "welcome_on" | "board_approved_on";

export type EnrollmentCheck = {
  key: string;
  label: string;
  role: EnrollmentRole;
  /** Explicação curta abaixo do item. */
  hint?: string;
  /** Precisa estar assinalado para avançar (só nos passos antes de gravar). */
  required?: boolean;
  /** Pede uma observação curta (gravada com o item). */
  note?: string;
  /** Data da inscrição mostrada junto do item. */
  field?: EnrollmentField;
  control?: ControlLink;
};

export const ENROLLMENT_STEP_IDS = [
  "triagem",
  "responsaveis",
  "documentos",
  "cadastro",
  "orientacao",
  "continuidade",
  "ficha_medica",
  "pagamento",
  "admissao",
  "acolhida",
  "comunicacao",
] as const;
export type EnrollmentStepId = (typeof ENROLLMENT_STEP_IDS)[number];
export const isEnrollmentStepId = (value: string): value is EnrollmentStepId =>
  (ENROLLMENT_STEP_IDS as readonly string[]).includes(value);

/** Passo final do andamento de uma inscrição gravada, depois dos passos do POP: o que falta e concluir. */
export const FINISH_STEP = "conclusao";
export type EnrollmentStepKey = EnrollmentStepId | typeof FINISH_STEP;

export type EnrollmentStep = {
  id: EnrollmentStepId;
  /** Rótulo curto na barra de passos. */
  label: string;
  title: string;
  /** Itens do POP que o passo cobre. */
  pop: string;
  roles: EnrollmentRole[];
  /** Falas e conversas: o que dizer ou combinar neste passo. */
  speech: string[];
  checks: EnrollmentCheck[];
  /** Passo antes de gravar o cadastro (estado só na tela). */
  draft: boolean;
};

export type EnrollmentContext = {
  flow: EnrollmentFlow;
  modality: EnrollmentModality;
  origin: EnrollmentOrigin;
  /** Menor de idade: envolve o responsável legal. */
  minor: boolean;
  /** Pioneiro maior: Doc 06b em vez do 06a. */
  adultPioneer: boolean;
};

// Itens de controle do Controle de dados (nomes do seed `associates_seed_control_items`).
export const CONTROL_ITEMS = {
  paxtu: "Dados individuais no Paxtu",
  ficha: "Ficha de associação",
  termo: "Termo de consentimento",
  medica: "Ficha médica impressa",
  integracao: "Integração",
} as const;

const associationForm = (ctx: EnrollmentContext) =>
  ctx.adultPioneer
    ? "Doc 06b – Ficha de associação de voluntários e pioneiros"
    : "Doc 06a – Ficha de associação de jovens e contribuintes";

function triagem(ctx: EnrollmentContext): EnrollmentStep {
  return {
    id: "triagem",
    label: "Triagem",
    title: "Recepção e verificação prévia",
    pop: "Itens 1 e 3",
    roles: ["DA", "DME"],
    speech: [
      "Conferir vaga, idade, seção e se já existe registro no Paxtu. Havendo registro válido, é transferência ou retorno: não duplicar.",
      "Provisório é o caminho preferido: até 30 dias corridos, sem prorrogação, e a UEB não deixa reutilizar.",
      "Nos casos limítrofes de idade, ouvir o jovem e a família e preferir o ramo seguinte.",
    ],
    checks: [
      { key: "vaga", label: "Vaga na seção conferida", role: "DA" },
      { key: "paxtu_consultado", label: "Registro no Paxtu consultado", role: "DA", required: true },
      ...(ctx.origin === "transferencia"
        ? [
            {
              key: "transferencia_paxtu",
              label: "Transferência encaminhada no Paxtu (sem criar outro registro)",
              role: "DA" as const,
            },
          ]
        : []),
    ],
    draft: true,
  };
}

function responsaveis(ctx: EnrollmentContext): EnrollmentStep {
  return {
    id: "responsaveis",
    label: ctx.minor ? "Responsáveis" : "Contatos",
    title: ctx.minor ? "Responsável legal e autorização" : "Contato de emergência",
    pop: "Item 2",
    roles: ["DA"],
    speech: ctx.minor
      ? [
          "Atender o responsável legal de preferência pessoalmente; na falta, seguir procedimento documentado e, em último caso, por telefone.",
          "Confirmar quem é o responsável legal, o contato de emergência e quem pode buscar o jovem. Os contatos ficam no Paxtu; aqui, só os nomes e o vínculo.",
          "Perguntar sobre restrições de guarda ou de contato com algum familiar.",
        ]
      : ["Maior de idade conduz a própria inscrição e indica o contato de emergência."],
    checks: ctx.minor
      ? [
          {
            key: "autorizacao_previa",
            label: "Autorização prévia escrita do responsável legal conferida",
            hint:
              ctx.modality === "provisorio"
                ? "Assinatura do responsável legal no Doc 06c (o termo 06d não substitui)."
                : "No documento que a contenha ou recolhida separadamente.",
            role: "DA",
            required: true,
          },
          { key: "responsavel_legal", label: "Responsável legal confirmado", role: "DA", required: true },
          {
            key: "emergencia",
            label: "Contato de emergência e quem pode buscar o jovem anotados",
            role: "DA",
          },
        ]
      : [{ key: "emergencia", label: "Contato de emergência indicado", role: "DA" }],
    draft: true,
  };
}

function documentos(ctx: EnrollmentContext): EnrollmentStep {
  const provisional = ctx.modality === "provisorio";
  return {
    id: "documentos",
    label: "Documentos",
    title: "Documentação antes de participar",
    pop: "Item 4",
    roles: ["DA"],
    speech: [
      "Doc 08: colher os dados do jovem, do responsável legal (se menor) e os contatos, e as informações essenciais de saúde para participar já: alergias, medicamentos, restrições e cuidados.",
      "Doc 06d: explicar o termo e colher as escolhas do titular ou do responsável, sem exigir autorizações facultativas para participar.",
      provisional
        ? "Doc 07: entregar a ficha médica impressa e combinar a devolução completa e assinada em até 30 dias."
        : "Doc 07: a ficha médica completa e assinada.",
    ],
    checks: [
      {
        key: "doc08",
        label: "Doc 08 – Ficha de dados do Paxtu preenchida (ou dados direto no sistema), com a saúde essencial",
        role: "DA",
        required: true,
        control: { item: CONTROL_ITEMS.paxtu, status: "ok" },
      },
      ...(provisional
        ? [
            {
              key: "doc06c",
              label: "Doc 06c – Ficha de registro provisório preenchida",
              hint: "Via à DF; o destaque com os contatos necessários vai para a chefia.",
              role: "DA" as const,
              required: true,
            },
          ]
        : [
            {
              key: "doc06a",
              label: `${associationForm(ctx)} preenchida`,
              hint: "No definitivo, não usar o Doc 06c.",
              role: "DA" as const,
              required: true,
              control: { item: CONTROL_ITEMS.ficha, status: "ok" as const },
            },
          ]),
      {
        key: "doc06d",
        label: "Doc 06d – Termo de ciência, compromisso e autorizações explicado e assinado",
        role: "DA",
        note: "Escolhas e restrições (opcional)",
        control: { item: CONTROL_ITEMS.termo, status: "ok" },
      },
      { key: "aceites_ueb", label: "Aceites da UEB conferidos no Paxtu", role: "DA" },
      provisional
        ? {
            key: "doc07_entregue",
            label: "Doc 07 – Ficha médica entregue impressa, com o prazo de devolução",
            role: "DA",
            field: "medical_due_on",
            control: { item: CONTROL_ITEMS.medica, status: "pendente" },
          }
        : {
            key: "doc07_recebida",
            label: "Doc 07 – Ficha médica recebida completa e assinada",
            hint: "Se ainda não veio, fica como pendência com prazo.",
            role: "DA",
            field: "medical_due_on",
            control: { item: CONTROL_ITEMS.medica, status: "ok" },
          },
    ],
    draft: true,
  };
}

const CADASTRO: EnrollmentStep = {
  id: "cadastro",
  label: "Cadastro",
  title: "Seção e cadastro",
  pop: "Itens 5 e 6",
  roles: ["DA", "DME"],
  speech: [
    "DME e chefia definem o ramo pela idade. A DA confirma registro e documentos; a chefia recebe os cuidados necessários.",
    "Sem os requisitos prévios, acolher e orientar, mas sem participação ativa.",
  ],
  checks: [],
  draft: true,
};

function orientacao(): EnrollmentStep {
  return {
    id: "orientacao",
    label: "Orientação",
    title: "Orientação inicial e finanças",
    pop: "Item 6",
    roles: ["DA", "DF"],
    speech: [
      "Apresentar a proposta educativa do escotismo e do grupo.",
      "Explicar a diferença entre mensalidade do grupo, registro nacional/regional e rateios de atividades, e como pagar ou pedir isenção.",
    ],
    checks: [
      { key: "proposta", label: "Proposta educativa apresentada", role: "DA" },
      { key: "carta", label: "Carta de boas-vindas entregue, assinada pelo diretor-presidente", role: "DA" },
      {
        key: "documentos_compartilhados",
        label: "Estatutos do GEAS e da UEB, POR, Doc 05, Projeto Educativo e Código de Conduta compartilhados",
        role: "DA",
      },
      { key: "financas", label: "Mensalidade, registro e rateios explicados", role: "DF" },
      {
        key: "pagamento_orientado",
        label: "Pagamento do registro encaminhado ou isenção pedida",
        role: "DF",
        note: "Acordos: dívida, parcelas, isenção (opcional)",
      },
    ],
    draft: false,
  };
}

const CONTINUIDADE: EnrollmentStep = {
  id: "continuidade",
  label: "Continuidade",
  title: "Continuidade após o provisório",
  pop: "Item 7",
  roles: ["DME"],
  speech: [
    "Conversar com o jovem e a família: querem continuar? Se não, registrar o encerramento (desligamento).",
    "Lembrar o prazo do provisório: sem registro efetivado, o jovem não participa depois do vencimento.",
  ],
  checks: [{ key: "continuidade", label: "Continuidade confirmada pela DME com a família", role: "DME" }],
  draft: false,
};

const FICHA_MEDICA: EnrollmentStep = {
  id: "ficha_medica",
  label: "Ficha médica",
  title: "Ficha médica (Doc 07)",
  pop: "Itens 7 e 10",
  roles: ["DA", "DME"],
  speech: [
    "Se a ficha médica ainda não voltou, lembrar a família do prazo.",
    "Ao receber, a DA encaminha à DME para conferir e completar a saúde no Paxtu, sem refazer o cadastro.",
  ],
  checks: [
    {
      key: "doc07_recebida",
      label: "Doc 07 – Ficha médica recebida completa e assinada",
      role: "DA",
      field: "medical_due_on",
      control: { item: CONTROL_ITEMS.medica, status: "ok" },
    },
    { key: "doc07_dme", label: "Encaminhada à DME, que completou a saúde no Paxtu", role: "DME" },
  ],
  draft: false,
};

const PAGAMENTO: EnrollmentStep = {
  id: "pagamento",
  label: "Pagamento",
  title: "Pagamento do registro ou isenção",
  pop: "Item 7",
  roles: ["DF"],
  speech: [
    "A DF encaminha o pagamento do registro definitivo ou a isenção.",
    "Lançar a renovação no Financeiro grava a validade de 12 meses a partir do pagamento e tira o prazo do provisório.",
  ],
  checks: [
    {
      key: "pagamento",
      label: "Pagamento do registro feito ou isenção decidida",
      role: "DF",
      note: "Acordos: dívida, parcelas, isenção (opcional)",
    },
  ],
  draft: false,
};

function admissao(ctx: EnrollmentContext): EnrollmentStep {
  return {
    id: "admissao",
    label: "Admissão",
    title: "Admissão e documentos",
    pop: "Item 9",
    roles: ["DA"],
    speech: [
      "Distinguir o jovem, os responsáveis legais, pedidos de associação como contribuinte e os contatos de emergência.",
      "A ficha de associação não substitui as escolhas do Doc 06d.",
      ...(ctx.adultPioneer
        ? ["Pioneirismo não é trabalho voluntário: o Doc 06b serve aos dois, sem confundi-los."]
        : []),
    ],
    checks: [
      // na inscrição definitiva a ficha já foi assinalada em Documentos
      ...(ctx.flow === "efetivacao"
        ? [
            {
              key: "doc06a",
              label: `${associationForm(ctx)} preenchida`,
              role: "DA" as const,
              control: { item: CONTROL_ITEMS.ficha, status: "ok" as const },
            },
          ]
        : []),
      {
        key: "aprovacao_diretoria",
        label: "Aprovação pela Diretoria registrada",
        role: "DA",
        field: "board_approved_on",
      },
      { key: "paxtu_efetivado", label: "Registro efetivado no Paxtu", role: "DA" },
      ...(ctx.origin === "transferencia"
        ? [{ key: "integracao_doc05", label: "Integração do transferido (item 9 do Doc 05)", role: "DME" as const }]
        : []),
    ],
    draft: false,
  };
}

function acolhida(ctx: EnrollmentContext): EnrollmentStep {
  return {
    id: "acolhida",
    label: "Acolhida",
    title: "Acolhida",
    pop: "Itens 8, 10 e 11",
    roles: ["DME", "Chefia"],
    speech: [
      ctx.minor
        ? "A DME recebe o jovem e o responsável legal e explica o propósito, direitos e deveres, a rotina, os custos, a proteção e os canais para comunicar preocupações."
        : "A DME recebe o jovem e explica o propósito, direitos e deveres, a rotina, os custos, a proteção e os canais para comunicar preocupações.",
      "Se o registro foi encaminhado durante a semana, a conversa pode ser no sábado seguinte: anote a data.",
      "A chefia conversa desde o ingresso, de forma adequada à idade, sobre convivência e vida em pequenos grupos.",
      "Convidar os demais familiares à conversa de acolhida, de preferência em até 30 dias, respeitando restrições de guarda e de contato.",
    ],
    checks: [
      {
        key: "acolhida",
        label: "Conversa de acolhida feita pela DME",
        role: "DME",
        field: "welcome_on",
        control: { item: CONTROL_ITEMS.integracao, status: "ok" },
      },
      { key: "chefia_conversa", label: "Chefia conversou sobre convivência e vida em equipe", role: "Chefia" },
      {
        key: "doc_acolhida",
        label: "Documento de Acolhida e Doc 09 – Ficha de habilidades e interesses entregues",
        role: "DME",
      },
      { key: "doc15", label: "Doc 15 – Dirigentes e escotistas enviado por e-mail ou WhatsApp", role: "DA" },
      ...(ctx.minor
        ? [
            {
              key: "convite_familia",
              label: "Convite para a conversa de acolhida entregue aos demais familiares",
              hint: "Quando aplicável.",
              role: "DME" as const,
            },
          ]
        : []),
    ],
    draft: false,
  };
}

function comunicacao(ctx: EnrollmentContext): EnrollmentStep {
  const efetivacao = ctx.flow === "efetivacao";
  return {
    id: "comunicacao",
    label: efetivacao ? "Conclusão" : "Comunicação",
    title: efetivacao ? "Informar e concluir" : "Chefia, saúde e comunicação",
    pop: efetivacao ? "Itens 7 e 12" : "Itens 6, 11 e 12",
    roles: ["DA", "DME"],
    speech: efetivacao
      ? ["Informar a família e a chefia do registro definitivo e do que ainda falta."]
      : [
          "Combinar os cuidados de saúde com a família e o jovem e compartilhar, reservadamente, só o necessário com quem vai executá-los. Nunca enviar fichas a grupos gerais.",
          "Pedir a concordância antes de incluir alguém nos grupos de WhatsApp; no destaque do provisório, só os contatos necessários.",
          "Os Docs 10, 12, 13, 14 e 22 saem do cadastro: nada a atualizar à mão. Não lançar promessa ou passagem que ainda não aconteceu.",
        ],
    checks: efetivacao
      ? [{ key: "familia_chefia_informadas", label: "Família e chefia informadas", role: "DA" }]
      : [
          ...(ctx.modality === "provisorio"
            ? [{ key: "paxtu_efetivado", label: "Registro provisório efetivado no Paxtu", role: "DA" as const }]
            : []),
          {
            key: "chefia_informada",
            label: "Chefia informada da situação e do vencimento do registro",
            role: "DA",
          },
          {
            key: "cuidados_saude",
            label: "Cuidados de saúde combinados só com quem vai executá-los",
            role: "DME",
          },
          { key: "whatsapp", label: "Concordância para os grupos de WhatsApp", role: "DA" },
        ],
    draft: false,
  };
}

/** Passos do fluxo, na ordem. Inscrição definitiva traz admissão e acolhida; provisória deixa para a efetivação. */
export function enrollmentSteps(ctx: EnrollmentContext): EnrollmentStep[] {
  if (ctx.flow === "efetivacao")
    return [CONTINUIDADE, FICHA_MEDICA, PAGAMENTO, admissao(ctx), acolhida(ctx), comunicacao(ctx)];
  return [
    triagem(ctx),
    responsaveis(ctx),
    documentos(ctx),
    CADASTRO,
    orientacao(),
    ...(ctx.modality === "definitivo" ? [admissao(ctx), acolhida(ctx)] : []),
    comunicacao(ctx),
  ];
}

/** Todos os itens do fluxo, cada chave uma vez (a primeira ocorrência vale). */
export function enrollmentChecks(ctx: EnrollmentContext): (EnrollmentCheck & { step: EnrollmentStepId })[] {
  const seen = new Set<string>();
  return enrollmentSteps(ctx).flatMap((step) =>
    step.checks
      .filter((check) => !seen.has(check.key) && seen.add(check.key))
      .map((check) => ({ ...check, step: step.id })),
  );
}

/** Chave aceita pelo banco (`enrollment_check_key`). */
export const isEnrollmentKey = (key: string) => /^[a-z0-9_]{1,40}$/.test(key);

// Andamento ---------------------------------------------------------------------------------------------------------

export type CheckMark = { at: string; by: string | null; note?: string | null };
export type EnrollmentMarks = Record<string, CheckMark>;

export type EnrollmentPendency = {
  key: string;
  label: string;
  role: EnrollmentRole;
  step: EnrollmentStepId;
  /** Prazo ligado ao item (ficha médica, acolhida marcada). */
  due: string | null;
  overdue: boolean;
};

/** Itens do fluxo ainda não assinalados, na ordem dos passos, com o prazo quando houver. */
export function enrollmentPending(
  ctx: EnrollmentContext,
  marks: EnrollmentMarks,
  fields: Partial<Record<EnrollmentField, string | null>>,
  today: string,
): EnrollmentPendency[] {
  return enrollmentChecks(ctx)
    .filter((check) => !marks[check.key])
    .map((check) => {
      const due = (check.field && check.field !== "board_approved_on" && fields[check.field]) || null;
      return {
        key: check.key,
        label: check.label,
        role: check.role,
        step: check.step,
        due,
        overdue: !!due && due < today,
      };
    });
}

/** Prazo de devolução da ficha médica: 30 dias da efetivação do provisório (a entrada). */
export function medicalDueOn(entry: string): string {
  const date = new Date(`${entry}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 30);
  return date.toISOString().slice(0, 10);
}

// Visitante ---------------------------------------------------------------------------------------------------------

/** Registro de visitante (item 3): só orientação; nada é gravado no app. */
export const VISITOR = {
  speech: [
    "Visita é gratuita, de um dia, sem pernoite e sem seguro escoteiro; até cinco dias por pessoa por ano.",
    "Depende de decisão da Diretoria e de compatibilidade com as regras local e nacional. Não substitui o provisório.",
  ],
  checks: [
    { key: "visita_diretoria", label: "Visita decidida pela Diretoria", role: "DA" as const },
    { key: "visita_ficha", label: "Ficha de visita preenchida com os dados que o Paxtu pede", role: "DA" as const },
    {
      key: "visita_autorizacao",
      label: "Autorização prévia escrita do responsável legal (menor)",
      role: "DA" as const,
    },
    { key: "visita_paxtu", label: "Formulário de visita preenchido no Paxtu", role: "DA" as const },
  ],
};

// Ramo pela idade ---------------------------------------------------------------------------------------------------

export type BranchSuggestion = {
  /** Ramo sugerido; nulo = fora das faixas (novo demais ou já passou do Pioneiro). */
  branch: ScoutBranch | null;
  /** Caso limítrofe: o outro ramo possível (a sugestão já é o seguinte). */
  alternative: ScoutBranch | null;
  note: string | null;
};

/**
 * Ramo pela idade (meses completos), pelas mesmas faixas das transições (`TRANSITIONS`, lib/associates/alerts.ts):
 * Filhote até 6½ (se o grupo tiver o ramo), Lobinho de 6½ a 10, Escoteiro de 11 a 14, Sênior de 15 a 17, Pioneiro
 * de 18 a 21. Entre o aviso e o crítico de uma transição (10–11, 14–15, 6½–7) é caso limítrofe: sugere o seguinte,
 * como pede o POP. Sênior → Pioneiro só no aniversário de 18.
 */
export function branchForAge(months: number | null, filhotes = FILHOTES_ENABLED): BranchSuggestion {
  if (months === null) return { branch: null, alternative: null, note: null };
  const lobinhoFrom = filhotes ? 7 * 12 : 6 * 12 + 6;
  if (filhotes && months < 6 * 12 + 6) return { branch: "filhote", alternative: null, note: null };
  if (filhotes && months < lobinhoFrom)
    return { branch: "lobinho", alternative: "filhote", note: "Idade de transição Filhote → Lobinho." };
  if (months < lobinhoFrom)
    return { branch: null, alternative: null, note: "Abaixo da idade do Ramo Lobinho (6 anos e meio)." };
  if (months < 10 * 12) return { branch: "lobinho", alternative: null, note: null };
  if (months < 11 * 12)
    return { branch: "escoteiro", alternative: "lobinho", note: "Idade de transição Lobinho → Escoteiro." };
  if (months < 14 * 12) return { branch: "escoteiro", alternative: null, note: null };
  if (months < 15 * 12)
    return { branch: "senior", alternative: "escoteiro", note: "Idade de transição Escoteiro → Sênior." };
  if (months < 18 * 12) return { branch: "senior", alternative: null, note: null };
  if (months < YOUTH_AGE_LIMIT * 12) return { branch: "pioneiro", alternative: null, note: null };
  return {
    branch: null,
    alternative: null,
    note: "O jovem precisa ter menos de 22 anos: a partir daí, a inscrição é de voluntário.",
  };
}

/** Jovem é quem tem menos de 22 anos; dos 22 em diante, a inscrição é de voluntário (POP 03). */
export const YOUTH_AGE_LIMIT = 22;
export const tooOldForYouth = (birth: string, on: string) => (monthsOld(birth, on) ?? 0) >= YOUTH_AGE_LIMIT * 12;

/** Meses completos entre o nascimento e `on`. */
export function monthsOld(birth: string | null, on: string): number | null {
  if (!birth) return null;
  const [by, bm, bd] = birth.split("-").map(Number);
  const [y, m, d] = on.split("-").map(Number);
  const total = (y - by) * 12 + (m - bm) - (d < bd ? 1 : 0);
  return total < 0 ? null : total;
}

// Duplicidade -------------------------------------------------------------------------------------------------------

/** Nome comparável: minúsculas, sem acento nem espaços repetidos. */
export const normalizeName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/**
 * Cadastros que podem ser a mesma pessoa: mesmo nome (sem acento/caixa) ou mesmo nascimento com o primeiro e o
 * último nome iguais. O assistente oferece retorno (desligado) ou avisa (ativo).
 */
export function sameAsPerson(
  input: { name: string; birth: string | null },
  person: { name: string; birth_date: string | null },
): boolean {
  const a = normalizeName(input.name);
  const b = normalizeName(person.name);
  if (!a || !b) return false;
  if (a === b) return !input.birth || !person.birth_date || input.birth === person.birth_date;
  if (!input.birth || input.birth !== person.birth_date) return false;
  const ends = (s: string) => {
    const parts = s.split(" ");
    return `${parts[0]} ${parts.at(-1)}`;
  };
  return ends(a) === ends(b);
}

/** Contexto de uma inscrição gravada: menoridade pela idade de hoje, pioneiro maior pelo ramo. */
export function enrollmentContext(
  enrollment: { flow: EnrollmentFlow; modality: EnrollmentModality; origin: EnrollmentOrigin },
  person: { branch: ScoutBranch; birth_date: string | null },
  today: string,
): EnrollmentContext {
  const months = monthsOld(person.birth_date, today);
  const minor = months === null || months < 18 * 12;
  return {
    flow: enrollment.flow,
    modality: enrollment.modality,
    origin: enrollment.origin,
    minor,
    adultPioneer: !minor && person.branch === "pioneiro",
  };
}

/** "por ANA SOUZA em 17/12/2026 14:03" (hora de São Paulo). */
export function markText(mark: { at: string; byLabel: string | null }) {
  const when = new Date(mark.at).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${mark.byLabel ? `por ${upperCaseName(mark.byLabel)} ` : ""}em ${when.replace(",", "")}`;
}

/** Pendências de uma inscrição gravada (perfil, Início): o contexto sai da pessoa e de hoje. */
export function pendingOf(
  enrollment: {
    flow: EnrollmentFlow;
    modality: EnrollmentModality;
    origin: EnrollmentOrigin;
    marks: EnrollmentMarks;
    medicalDueOn: string | null;
    welcomeOn: string | null;
  },
  person: { branch: ScoutBranch; birth_date: string | null },
  today: string,
): EnrollmentPendency[] {
  return enrollmentPending(
    enrollmentContext(enrollment, person, today),
    enrollment.marks,
    { medical_due_on: enrollment.medicalDueOn, welcome_on: enrollment.welcomeOn },
    today,
  );
}

/** Texto de cada chave de item, em qualquer fluxo (histórico de alterações). */
export const ENROLLMENT_CHECK_LABELS: Record<string, string> = Object.fromEntries(
  (["inscricao", "efetivacao"] as const)
    .flatMap((flow) =>
      (["provisorio", "definitivo"] as const).flatMap((modality) =>
        [true, false].flatMap((minor) =>
          enrollmentChecks({ flow, modality, origin: "transferencia", minor, adultPioneer: false }).map((c) => [
            c.key,
            c.label,
          ]),
        ),
      ),
    )
    .concat(VISITOR.checks.map((c) => [c.key, c.label])),
);

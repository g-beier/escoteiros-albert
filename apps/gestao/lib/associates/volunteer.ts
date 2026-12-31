import type { ControlLink, EnrollmentRole, EnrollmentMarks } from "./enrollment";
import { CONTROL_ITEMS, monthsOld } from "./enrollment";
import { ageInYears, type ScoutBranch } from "./model";

// Assistente do POP 03 – Inscrição de voluntários (content/pops/inscricao-de-voluntarios.md): passos, falas e itens a
// assinalar, da entrevista ao começo da experiência. O que vem meses depois (fichas, integração, fim do ATV) fica no Controle de dados. Puro: a tela e o servidor usam o mesmo catálogo.
// A chave de cada item é o que fica gravado em `volunteer_admissions.checks`: nunca renomear uma chave em uso. Todas
// começam por "v_": o histórico junta os textos daqui com os do POP 01.

export const VOLUNTEER_ORIGINS = ["novo", "transferencia", "retorno", "pioneiro", "adulto"] as const;
export type VolunteerOrigin = (typeof VOLUNTEER_ORIGINS)[number];
export const volunteerOriginLabels: Record<VolunteerOrigin, string> = {
  novo: "Primeiro registro",
  transferencia: "Transferência de outro grupo",
  retorno: "Retorno ao grupo",
  pioneiro: "Pioneiro do grupo",
  adulto: "Adulto já associado",
};
export const volunteerOriginHints: Record<VolunteerOrigin, string> = {
  novo: "Sem registro válido no Paxtu.",
  transferencia: "Registro válido em outro grupo: transferir, não duplicar.",
  retorno: "Já foi do grupo: volta com o mesmo cadastro.",
  pioneiro: "Jovem ativo que passa ao ramo Adulto, com o mesmo cadastro.",
  adulto: "Já está no cadastro como adulto e vai assumir uma função.",
};
export const isVolunteerOrigin = (value: string): value is VolunteerOrigin =>
  (VOLUNTEER_ORIGINS as readonly string[]).includes(value);

/** Quem ainda não tem cadastro no grupo (o candidato existe só no andamento). */
export const isNewPerson = (origin: VolunteerOrigin) => origin === "novo" || origin === "transferencia";

/** Situação de um cadastro que já existe; nulo = não pode ser voluntário (jovem de outro ramo). */
export function originOfPerson(person: { active: boolean; branch: ScoutBranch }): VolunteerOrigin | null {
  if (!person.active) return "retorno";
  if (person.branch === "adulto") return "adulto";
  return person.branch === "pioneiro" ? "pioneiro" : null;
}

export type VolunteerOutcome = "concluida" | "desistencia";

/** Datas do andamento que um item pede. */
export type VolunteerField = "medical_due_on" | "board_approved_on";
export const VOLUNTEER_FIELDS: readonly VolunteerField[] = ["medical_due_on", "board_approved_on"];

export type VolunteerCheck = {
  key: string;
  label: string;
  role: EnrollmentRole;
  hint?: string;
  /** Precisa estar assinalado para cadastrar (passos de antes) ou para começar a experiência (os do registro). */
  required?: boolean;
  note?: string;
  field?: VolunteerField;
  control?: ControlLink;
};

export const VOLUNTEER_STEP_IDS = [
  "entrevista",
  "materiais",
  "selecao",
  "cadastro",
  "registro",
  "pagamento",
  "fichas",
  "experiencia",
  "formacao",
] as const;
export type VolunteerStepId = (typeof VOLUNTEER_STEP_IDS)[number];
export const VOLUNTEER_FINISH = "conclusao";
export type VolunteerStepKey = VolunteerStepId | typeof VOLUNTEER_FINISH;
export const isVolunteerStepKey = (value: string): value is VolunteerStepKey =>
  value === VOLUNTEER_FINISH || (VOLUNTEER_STEP_IDS as readonly string[]).includes(value);

export type VolunteerStep = {
  id: VolunteerStepId;
  label: string;
  title: string;
  /** Itens do POP que o passo cobre. */
  pop: string;
  roles: EnrollmentRole[];
  speech: string[];
  checks: VolunteerCheck[];
};

/** Itens do Controle de dados que só o adulto tem (nomes do seed `control_items_seed`). */
export const VOLUNTEER_CONTROL_ITEMS = {
  atv: "ATV",
  /** Pendente com a data = experiência em andamento; OK = concluída. */
  estagio: "Início do estágio",
  nomeacao: "Certificado de eleição/nomeação",
  ppf: "PPF",
} as const;

export function volunteerSteps(origin: VolunteerOrigin): VolunteerStep[] {
  const steps: VolunteerStep[] = [
    {
      id: "entrevista",
      label: "Entrevista",
      title: "Necessidade, perfil e entrevista",
      pop: "Itens 1 e 2",
      roles: ["DP", "DME"],
      speech: [
        "Apresentar o propósito, os princípios, a Lei e a Promessa, o perfil do adulto e as tarefas, o tempo e os limites da função.",
        "Explicar a formação contínua, o apoio do APF, o registro, a proteção e os canais para comunicar preocupações.",
        "Informar os custos indiretos, o apoio do grupo e a eventual contribuição financeira, que não se confunde com o trabalho voluntário.",
        "Formação escoteira prévia não é condição para entrar.",
      ],
      checks: [
        { key: "v_vaga", label: "Vaga e perfil definidos, ouvida a chefia quando for escotista", role: "DME" },
        { key: "v_disponibilidade", label: "Disponibilidade e compatibilidade com a função confirmadas", role: "DME" },
        { key: "v_expectativas", label: "Expectativas, custos e compromisso conversados", role: "DME" },
      ],
    },
    {
      id: "materiais",
      label: "Materiais",
      title: "Materiais e orientação",
      pop: "Item 3",
      roles: ["DME"],
      speech: [
        "Enviar as instruções e os links oficiais dos documentos e do curso de proteção exigidos.",
        "Confirmar que o candidato entendeu os próximos passos.",
      ],
      checks: [
        {
          key: "v_materiais",
          label:
            "Estatutos do GEAS e da UEB, POR, Doc 05, Projeto Educativo, Código de Conduta e Lei e Promessa para adultos compartilhados",
          role: "DME",
        },
        { key: "v_doc17", label: "Doc 17 – Voluntariado escoteiro entregue", role: "DME" },
        { key: "v_links", label: "Instruções e links dos documentos e do curso de proteção enviados", role: "DME" },
      ],
    },
    {
      id: "selecao",
      label: "Seleção",
      title: "Seleção e requisitos prévios",
      pop: "Itens 4 e 5",
      roles: ["DME", "DA", "DP"],
      speech: [
        "Levar a decisão de ingresso à Diretoria (a Presidência, por exemplo) e registrar a data e a referência (a reunião, por exemplo). A data da decisão é a de ingresso no grupo.",
        "A declaração de idoneidade não é substituída pelo Doc 06d nem dispensa documentos ou checagens.",
        "A meta é começar a experiência em até duas semanas da entrevista, sem dispensar requisitos.",
      ],
      checks: [
        {
          key: "v_ingresso",
          label: "Decisão de ingresso favorável da Diretoria registrada",
          hint: "Quem responde é a Diretoria: em reunião ou pela Presidência (DP), por exemplo.",
          role: "DP",
          required: true,
          field: "board_approved_on",
          note: "Referência da decisão (opcional)",
        },
        { key: "v_documentos", label: "Identidade e documentação conferidas", role: "DA", required: true },
        {
          key: "v_idoneidade",
          label: "Declaração de idoneidade e verificações exigidas conferidas",
          role: "DA",
          required: true,
        },
        { key: "v_curso", label: "Aprovação no curso de proteção exigido conferida", role: "DME", required: true },
        ...(origin === "novo"
          ? []
          : [
              {
                key: "v_registro_anterior",
                label:
                  origin === "transferencia"
                    ? "Registro anterior regular e transferência encaminhada no Paxtu (sem criar outro)"
                    : "Registro anterior conferido no Paxtu (sem criar outro)",
                role: "DA" as const,
                required: true,
              },
            ]),
      ],
    },
    {
      id: "cadastro",
      label: "Cadastro",
      title: "Cadastro no grupo",
      pop: "Item 6",
      roles: ["DA"],
      speech: [
        "O cadastro aqui guarda nome, nascimento e datas. Documentos, contatos e saúde ficam no Paxtu.",
        "Entrar no cadastro não autoriza o início das tarefas: faltam o registro efetivado e o ATV.",
      ],
      checks: [],
    },
    {
      id: "registro",
      label: "Registro",
      title: "Registro e documentos",
      pop: "Item 6",
      roles: ["DME", "DA", "DP"],
      speech: [
        "Explicar o Doc 06d e colher as escolhas do adulto, em nome próprio: conduta, proteção, privacidade e autorizações, inclusive imagem e voz.",
        "Autorizações facultativas não condicionam o ingresso.",
        "Eleição ou nomeação seguem o Estatuto. O ATV não substitui esses atos.",
      ],
      checks: [
        {
          key: "v_paxtu",
          label: "Dados preenchidos no Paxtu",
          role: "DME",
          control: { item: CONTROL_ITEMS.paxtu, status: "ok" },
        },
        {
          key: "v_doc06b",
          label: "Doc 06b – Ficha de associação de voluntários e pioneiros preenchida",
          role: "DME",
          control: { item: CONTROL_ITEMS.ficha, status: "ok" },
        },
        {
          key: "v_doc06d",
          label: "Doc 06d – Termo de ciência, compromisso e autorizações explicado e assinado",
          role: "DME",
          required: true,
          note: "Escolhas e restrições (opcional)",
          control: { item: CONTROL_ITEMS.termo, status: "ok" },
        },
        { key: "v_aceites", label: "Aceites da UEB conferidos no Paxtu", role: "DA", required: true },
        {
          key: "v_nomeacao",
          label: "Eleição ou nomeação providenciada, conforme a função",
          role: "DP",
          control: { item: VOLUNTEER_CONTROL_ITEMS.nomeacao, status: "ok" },
        },
        { key: "v_efetivado", label: "Registro efetivado no Paxtu", role: "DA", required: true },
      ],
    },
    {
      id: "pagamento",
      label: "Pagamento",
      title: "Pagamento do registro ou isenção",
      pop: "Item 6",
      roles: ["DF"],
      speech: ["A DF recebe o encaminhamento e orienta o pagamento ou a isenção."],
      checks: [
        {
          key: "v_pagamento",
          label: "Pagamento do registro feito ou isenção decidida",
          role: "DF",
          note: "Acordos: dívida, parcelas, isenção (opcional)",
        },
      ],
    },
    {
      id: "fichas",
      label: "Fichas",
      title: "Saúde, habilidades e comunicação",
      pop: "Itens 7 e 11",
      roles: ["DME"],
      speech: [
        "Colher no registro o essencial de saúde: alergias, medicamentos, restrições e cuidados. Vai para o Paxtu, nunca para este app.",
        "Informar os cuidados só a quem vai executá-los. Saúde, sozinha, não é critério de aptidão nem de idoneidade.",
      ],
      checks: [
        { key: "v_saude", label: "Informações essenciais de saúde colhidas no Paxtu", role: "DME" },
        {
          key: "v_doc07_entregue",
          label: "Doc 07 – Ficha médica e Doc 09 – Ficha de habilidades e interesses entregues",
          hint: "Devolução em até 30 dias do registro. O Controle de dados acompanha.",
          role: "DME",
          field: "medical_due_on",
          control: { item: CONTROL_ITEMS.medica, status: "pendente" },
        },
        { key: "v_whatsapp", label: "Concordância para os grupos de WhatsApp", role: "DME" },
      ],
    },
    {
      id: "experiencia",
      label: "Experiência",
      title: "ATV e início da experiência",
      pop: "Itens 5 e 8",
      roles: ["DME", "DP"],
      speech: [
        "Definir com o voluntário a função, as atividades, o APF que o acompanha, o apoio, as datas e como será a avaliação.",
        "A experiência dura de um a quatro meses. Não é o registro provisório.",
        "Antes de atuar: registro efetivado, proteção, Doc 06d, aceites e ATV assinado.",
        "Perto do fim do ATV, o Início avisa: a conversa de avaliação e o novo ATV ficam no Controle de dados.",
      ],
      checks: [
        { key: "v_atv", label: "ATV de experiência assinado", role: "DME", required: true },
        { key: "v_apresentado", label: "Voluntário apresentado à equipe", role: "Chefia" },
      ],
    },
    {
      id: "formacao",
      label: "Formação",
      title: "Formação, Promessa e apoio",
      pop: "Item 9",
      roles: ["DME", "APF"],
      speech: [
        "Apresentar o APF e começar o Plano Pessoal de Formação pela função, experiência e competências.",
        "Preparar para a Promessa desde o início, sem cerimônia automática nem repetição para quem já a fez.",
      ],
      checks: [
        { key: "v_apf", label: "APF apresentado ao voluntário", role: "DME" },
        {
          key: "v_ppf",
          label: "Plano Pessoal de Formação iniciado",
          role: "APF",
          control: { item: VOLUNTEER_CONTROL_ITEMS.ppf, status: "ok" },
        },
        { key: "v_promessa", label: "Oportunidade de Promessa ou renovação combinada", role: "DME" },
      ],
    },
  ];
  // quem já é adulto do grupo não passa pelo cadastro
  return origin === "adulto" ? steps.filter((step) => step.id !== "cadastro") : steps;
}

export const volunteerChecks = (origin: VolunteerOrigin) =>
  volunteerSteps(origin).flatMap((step) => step.checks.map((check) => ({ ...check, step: step.id })));

/** Obrigatórios de antes do cadastro ou, com `trial`, todos os de antes da experiência, ainda sem marcar. */
export function missingRequired(origin: VolunteerOrigin, marks: EnrollmentMarks, until: "cadastro" | "experiencia") {
  const limit = VOLUNTEER_STEP_IDS.indexOf(until);
  return volunteerChecks(origin).filter(
    (check) => check.required && !marks[check.key] && VOLUNTEER_STEP_IDS.indexOf(check.step) <= limit,
  );
}

/** O que falta, em texto: os obrigatórios e a data da decisão, que é a de ingresso. */
export const missingLabels = (
  v: { origin: VolunteerOrigin; marks: EnrollmentMarks; boardApprovedOn: string | null },
  until: "cadastro" | "experiencia",
) => [
  ...missingRequired(v.origin, v.marks, until).map((check) => check.label),
  ...(v.boardApprovedOn ? [] : ["Data da decisão de ingresso"]),
];

/** Já cadastrado com a data da decisão como ingresso: daqui em diante, ela se corrige na ficha. */
export const enteredByDecision = (v: { origin: VolunteerOrigin; enrolledOn: string | null }) =>
  !!v.enrolledOn && v.origin !== "adulto" && v.origin !== "pioneiro";

export const VOLUNTEER_MIN_AGE = 18;
/** Voluntário tem 18 anos completos na data de ingresso; nulo = pode. */
export function volunteerAgeIssue(birthDate: string, joinedOn: string): string | null {
  const age = ageInYears(birthDate, joinedOn);
  return age !== null && age >= VOLUNTEER_MIN_AGE
    ? null
    : `O voluntário precisa ter ao menos ${VOLUNTEER_MIN_AGE} anos na data de ingresso.`;
}

// Andamento ---------------------------------------------------------------------------------------------------------

export type VolunteerPhase = "candidato" | "registro" | "experiencia";
export const volunteerPhaseLabels: Record<VolunteerPhase, string> = {
  candidato: "Candidato a voluntário",
  registro: "Registro do voluntário",
  experiencia: "Experiência do voluntário",
};

export type VolunteerProgress = {
  origin: VolunteerOrigin;
  marks: EnrollmentMarks;
  interviewOn: string;
  enrolledOn: string | null;
  medicalDueOn: string | null;
  /** Nula com a experiência marcada para depois: a função só é registrada quando ela começa. */
  functionId: string | null;
  trialStart: string | null;
  trialEnd: string | null;
};

export function volunteerPhase(v: Pick<VolunteerProgress, "enrolledOn" | "trialStart">): VolunteerPhase {
  if (v.trialStart) return "experiencia";
  return v.enrolledOn ? "registro" : "candidato";
}

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Meta do grupo (item 5): começar a experiência em até duas semanas da entrevista. */
export const START_GOAL_DAYS = 14;
export const startGoal = (interviewOn: string) => addDays(interviewOn, START_GOAL_DAYS);

export type VolunteerDue = {
  kind: "inicio" | "funcao";
  label: string;
  on: string;
  tone: "late" | "soon" | "later";
};

/** Prazo do andamento: a meta de início ou, com a experiência marcada para depois, o dia de registrar a função. */
export function volunteerDue(v: VolunteerProgress, today: string): VolunteerDue | null {
  const next: Omit<VolunteerDue, "tone"> | null = !v.trialStart
    ? { kind: "inicio", label: "Meta para começar a experiência", on: startGoal(v.interviewOn) }
    : !v.functionId
      ? { kind: "funcao", label: "Começo da experiência: registrar a função", on: v.trialStart }
      : null;
  if (!next) return null;
  return { ...next, tone: next.on < today ? "late" : next.on <= addDays(today, START_GOAL_DAYS) ? "soon" : "later" };
}

/** Itens sem marcar, na ordem dos passos. */
export const volunteerPending = (v: Pick<VolunteerProgress, "origin" | "marks">) =>
  volunteerChecks(v.origin).filter((check) => !v.marks[check.key]);

/** Passo em que o andamento reabre: o primeiro com algo por fazer, sem passar do cadastro ou da experiência. */
export function resumeStep(v: VolunteerProgress, today: string): VolunteerStepKey {
  for (const step of volunteerSteps(v.origin)) {
    if (step.id === "cadastro" && !v.enrolledOn) return step.id;
    if (step.id === "experiencia" && (!v.trialStart || (!v.functionId && v.trialStart <= today))) return step.id;
    if (step.checks.some((check) => !v.marks[check.key])) return step.id;
  }
  return VOLUNTEER_FINISH;
}

/** Término sugerido: três meses depois do início, dentro da diretriz de um a quatro. */
export const TRIAL_MONTHS = 3;
export function suggestedTrialEnd(start: string): string {
  if (!/^[12]\d{3}-\d{2}-\d{2}$/.test(start)) return "";
  const [year, month, day] = start.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(year, month - 1 + TRIAL_MONTHS + 1, 0, 12));
  last.setUTCDate(Math.min(day, last.getUTCDate()));
  return last.toISOString().slice(0, 10);
}

/** Duração fora da diretriz do grupo (um a quatro meses): avisa, não impede. */
export function trialLengthNote(start: string, end: string): string | null {
  if (!start || !end || end <= start) return null;
  const months = monthsOld(start, end) ?? 0;
  if (months < 1) return "Menos de um mês: a diretriz do grupo é de um a quatro meses.";
  if (monthsOld(start, addDays(end, -1))! >= 4)
    return "Mais de quatro meses: a diretriz do grupo é de um a quatro meses.";
  return null;
}

/** Texto de cada item (histórico de alterações). */
export const VOLUNTEER_CHECK_LABELS: Record<string, string> = Object.fromEntries(
  volunteerChecks("transferencia").map((check) => [check.key, check.label]),
);

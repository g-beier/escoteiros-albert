import type { ControlItem, ControlStatus } from "./controls";
import { kinshipLabels, type Kinship } from "./relatives";

/**
 * Assistente de desligamento (`/associados/desligamento`): que acessos cada pessoa perde. Mesma regra do trigger
 * `associates_sync_active` ao gravar a saída: nos itens ativos "remover no desligamento", situações com acesso viram
 * "a remover", na pessoa e nos responsáveis do jovem que não acompanham outro jovem ativo nem são associados ativos.
 * Antes de desligar mostra o que vai acontecer; depois, o que falta remover e o que já saiu.
 */

/** Pessoas por vez: os ids vão na URL, que tem de caber no limite de cabeçalhos do servidor (16 KB, com o Referer). */
export const MAX_LEAVING = 100;

/** Situações que dão acesso: no desligamento viram "a remover" (as mesmas do trigger). */
export const REMOVABLE_STATUSES: readonly ControlStatus[] = ["ok", "desatualizado", "a_verificar", "convidado"];

export type LeavePerson = {
  id: string;
  name: string;
  active: boolean;
  /** Data da última saída (desligado), para saber o que foi removido neste desligamento. */
  leftOn: string | null;
  /** Data da última entrada: o desligamento não pode ser antes dela. */
  enteredOn: string | null;
};

export type LeaveRelative = {
  id: string;
  name: string;
  /** Vínculos com as pessoas da seleção, na ordem da ficha. */
  links: { associateId: string; kinship: Kinship; kinshipNote: string | null }[];
  /** Acompanha outro jovem ativo (fora da seleção) ou é associado ativo: continua no grupo. */
  staysInGroup: boolean;
};

export type LeaveStatus = {
  associateId: string | null;
  relativeId: string | null;
  itemId: string;
  status: ControlStatus;
  statusDate: string | null;
  /** Observação da célula: a marcação de removido a mantém. */
  note?: string | null;
};

export type RemovalItem = Pick<ControlItem, "id" | "name" | "directorate" | "kind" | "removal_hint" | "removal_url">;

/** `vai_remover`: ainda ativo, vira "a remover" ao desligar; `a_remover` e `removido`: depois do desligamento. */
export type RemovalState = "vai_remover" | "a_remover" | "removido";

export type RemovalTask = { item: RemovalItem; state: RemovalState; statusDate: string | null; note: string | null };

export type RemovalGroup = {
  /** `a:<id>` ou `r:<id>`. */
  key: string;
  person: { id: string; relative: boolean };
  name: string;
  /** Para responsáveis: "Mãe de ANA" (nomes como vieram; a tela aplica a caixa). */
  relation: { kinship: string; of: string[] } | null;
  /** Data do desligamento que abriu os "a remover" (do associado; do responsável, a do jovem): desmarcar volta a ela. */
  leftOn: string | null;
  tasks: RemovalTask[];
};

const kinshipName = (link: LeaveRelative["links"][number]) =>
  link.kinship === "outro" && link.kinshipNote ? link.kinshipNote : kinshipLabels[link.kinship];

/**
 * Acessos por pessoa, na ordem da seleção: cada associado e, logo depois, os responsáveis dele que saem junto (um
 * responsável de irmãos aparece uma vez). Itens na ordem recebida (`items`: só os ativos e removidos no desligamento).
 * Pessoas sem nada a remover ficam de fora.
 */
export function removalGroups(
  people: readonly LeavePerson[],
  relatives: readonly LeaveRelative[],
  items: readonly RemovalItem[],
  statuses: readonly LeaveStatus[],
): RemovalGroup[] {
  const byPerson = new Map<string, LeaveStatus[]>();
  for (const status of statuses) {
    const key = status.relativeId ? `r:${status.relativeId}` : `a:${status.associateId}`;
    byPerson.set(key, [...(byPerson.get(key) ?? []), status]);
  }
  const tasksOf = (key: string, active: boolean, since: string | null): RemovalTask[] => {
    const list = byPerson.get(key) ?? [];
    return items.flatMap<RemovalTask>((item) => {
      const status = list.find((s) => s.itemId === item.id);
      if (!status) return [];
      if (active)
        return REMOVABLE_STATUSES.includes(status.status)
          ? [{ item, state: "vai_remover", statusDate: null, note: status.note ?? null }]
          : [];
      if (status.status === "a_remover")
        return [{ item, state: "a_remover", statusDate: status.statusDate, note: status.note ?? null }];
      // removido depois da saída: feito neste desligamento (um removido antigo não conta)
      if (status.status === "removido" && since && status.statusDate && status.statusDate >= since)
        return [{ item, state: "removido", statusDate: status.statusDate, note: status.note ?? null }];
      return [];
    });
  };

  const groups: RemovalGroup[] = [];
  const shown = new Set<string>();
  for (const person of people) {
    const tasks = tasksOf(`a:${person.id}`, person.active, person.leftOn);
    if (tasks.length)
      groups.push({
        key: `a:${person.id}`,
        person: { id: person.id, relative: false },
        name: person.name,
        relation: null,
        leftOn: person.leftOn,
        tasks,
      });
    for (const relative of relatives) {
      if (shown.has(relative.id) || !relative.links.some((link) => link.associateId === person.id)) continue;
      // os jovens da seleção ligados a este responsável
      const youth = relative.links.flatMap((link) => {
        const linked = people.find((p) => p.id === link.associateId);
        return linked ? [{ link, person: linked }] : [];
      });
      // antes de desligar: só sai junto quem não fica no grupo; depois, vale o que está gravado
      const active = youth.some((y) => y.person.active);
      if (active && relative.staysInGroup) continue;
      const since = youth.reduce<string | null>(
        (latest, y) => (y.person.leftOn && (!latest || y.person.leftOn > latest) ? y.person.leftOn : latest),
        null,
      );
      const relativeTasks = tasksOf(`r:${relative.id}`, active, since);
      if (!relativeTasks.length) continue;
      shown.add(relative.id);
      groups.push({
        key: `r:${relative.id}`,
        person: { id: relative.id, relative: true },
        name: relative.name,
        relation: { kinship: kinshipName(youth[0]!.link), of: youth.map((y) => y.person.name) },
        leftOn: since,
        tasks: relativeTasks,
      });
    }
  }
  return groups;
}

/** Quantos acessos já saíram e quantos são, depois do desligamento (`vai_remover` não conta). */
export function removalProgress(groups: readonly RemovalGroup[]) {
  let done = 0;
  let total = 0;
  for (const group of groups)
    for (const task of group.tasks) {
      if (task.state === "vai_remover") continue;
      total += 1;
      if (task.state === "removido") done += 1;
    }
  return { done, total, pending: total - done };
}

/** Um acesso de uma pessoa: a linha da remoção. */
export type RemovalRow = { group: RemovalGroup; task: RemovalTask };

/**
 * As mesmas linhas por acesso (item → pessoas), na ordem dos itens: tirar várias pessoas do mesmo grupo de WhatsApp
 * numa vez só. Itens sem ninguém ficam de fora.
 */
export function removalByItem(groups: readonly RemovalGroup[]): { item: RemovalItem; rows: RemovalRow[] }[] {
  const byItem = new Map<string, { item: RemovalItem; rows: RemovalRow[] }>();
  for (const group of groups)
    for (const task of group.tasks) {
      const entry = byItem.get(task.item.id) ?? { item: task.item, rows: [] };
      entry.rows.push({ group, task });
      byItem.set(task.item.id, entry);
    }
  return [...byItem.values()];
}

/**
 * Quem ainda tem acesso a remover, para o aviso do perfil: `self` = a própria pessoa; os demais pelo parentesco
 * ("mãe"), para o aviso dizer de quem é o acesso que não aparece no Controle de dados do perfil.
 */
export function pendingOwners(groups: readonly RemovalGroup[]): { self: number; relatives: string[] } {
  let self = 0;
  const relatives: string[] = [];
  for (const group of groups) {
    const pending = group.tasks.filter((t) => t.state === "a_remover").length;
    if (!pending) continue;
    if (group.relation) relatives.push(group.relation.kinship.toLowerCase());
    else self += pending;
  }
  return { self, relatives: [...new Set(relatives)] };
}

/** Pendência no Financeiro de quem sai: mensalidades atrasadas no ano e saldo em aberto em Devedores. */
export type LeavePendency = { associateId: string; overdueMonths: number; openDebtCents: number };

/**
 * O que o passo de pendências mostra: `lista` (quem lê o Financeiro), `sem_acesso` (não lê: pede para conferir com a
 * tesouraria) ou `nada` (lê e não há pendência). Nos dois primeiros, avançar pede "Ciente".
 */
export function pendencyView(
  canReadFinance: boolean,
  pendencies: readonly LeavePendency[],
): "lista" | "sem_acesso" | "nada" {
  if (!canReadFinance) return "sem_acesso";
  return pendencies.some((p) => p.overdueMonths > 0 || p.openDebtCents > 0) ? "lista" : "nada";
}

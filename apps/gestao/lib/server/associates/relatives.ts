import type { Kinship, Relative, RelativeLink } from "@/lib/associates/relatives";
import { DataError, type Db } from "@/lib/server/db";
import { rows, rpc, type Tx } from "@/lib/server/pg/db";

// Familiares dos jovens (041): leituras de `relatives` e `relative_link_rows`; escritas só pelas funções auditadas
// relatives_* (conferem `can_manage_associates`; só jovem, ramo ≠ adulto, tem familiar).

const LINK_COLUMNS =
  "id, associate_id, relative_id, relative_name, relative_associate_id, kinship, kinship_note, legal, financial, position, sibling_count";

/** Familiares do grupo, por nome (para vincular um existente a outro jovem). */
export async function list(db: Db, groupId: string): Promise<Relative[]> {
  return rows<Relative>(
    db,
    (sql) =>
      sql`select id, name, associate_id, notes from public.relatives where group_id = ${groupId} order by name limit 10000`,
  );
}

/** Vínculos jovem × familiar do grupo (matriz da aba Jovens). */
export async function links(db: Db, groupId: string): Promise<RelativeLink[]> {
  return rows<RelativeLink>(
    db,
    (sql) =>
      sql`select ${sql.unsafe(LINK_COLUMNS)} from public.relative_link_rows where group_id = ${groupId} limit 20000`,
  );
}

/** Vínculos de um jovem. */
export async function linksOf(db: Db, associateId: string): Promise<RelativeLink[]> {
  return rows<RelativeLink>(
    db,
    (sql) => sql`select ${sql.unsafe(LINK_COLUMNS)} from public.relative_link_rows where associate_id = ${associateId}`,
  );
}

export type LinkInput = { kinship: Kinship; kinshipNote: string | null; legal: boolean; financial: boolean };

/**
 * Familiar informado no cadastro de um jovem: um familiar já cadastrado (`relativeId`), um associado do grupo
 * (`relativeAssociateId`: a mãe escotista cujo primeiro filho chega à idade) ou um nome novo.
 */
export type FamilyInput = LinkInput & {
  relativeId: string | null;
  relativeAssociateId: string | null;
  name: string | null;
};

/**
 * Vincula os familiares ao jovem recém-cadastrado, na mesma transação. Um associado que já é familiar de outro jovem
 * reaproveita esse cadastro de familiar (nunca dois para a mesma pessoa); senão nasce um familiar ligado a ele.
 */
export async function attachFamily(sql: Tx, associateId: string, family: FamilyInput[]) {
  for (const relative of family) {
    let relativeId = relative.relativeId;
    let name = relative.name;
    if (!relativeId && relative.relativeAssociateId) {
      const [found] = await sql`select r.id, a.name from public.associates a
        left join public.relatives r on r.associate_id = a.id and r.group_id = a.group_id
        where a.id = ${relative.relativeAssociateId}::uuid order by r.created_at nulls last limit 1`;
      if (!found) throw new DataError("Associado do familiar não encontrado.");
      relativeId = (found.id as string | null) ?? null;
      name = found.name as string;
    }
    if (relativeId) {
      await sql`select public.relatives_link(${associateId}::uuid, ${relativeId}::uuid,
        ${relative.kinship}::public.relative_kinship, ${relative.kinshipNote}, ${relative.legal}, ${relative.financial})`;
    } else {
      await sql`select public.relatives_create(${associateId}::uuid, ${name},
        ${relative.kinship}::public.relative_kinship, ${relative.kinshipNote}, ${relative.legal},
        ${relative.financial}, ${relative.relativeAssociateId}::uuid)`;
    }
  }
}

/** Cria o familiar e o vincula ao jovem (com as situações iniciais dos itens de familiar). */
export async function create(
  db: Db,
  associateId: string,
  input: LinkInput & { name: string; relativeAssociateId: string | null },
): Promise<string> {
  return rpc(db, "relatives_create", {
    p_associate_id: associateId,
    p_name: input.name,
    p_kinship: input.kinship,
    p_kinship_note: input.kinshipNote,
    p_legal: input.legal,
    p_financial: input.financial,
    p_relative_associate_id: input.relativeAssociateId,
  });
}

/** Vincula um familiar já cadastrado (ex.: a mãe do irmão) a outro jovem. */
export async function link(db: Db, associateId: string, relativeId: string, input: LinkInput): Promise<string> {
  return rpc(db, "relatives_link", {
    p_associate_id: associateId,
    p_relative_id: relativeId,
    p_kinship: input.kinship,
    p_kinship_note: input.kinshipNote,
    p_legal: input.legal,
    p_financial: input.financial,
  });
}

export async function updateLink(db: Db, linkId: string, input: LinkInput): Promise<void> {
  await rpc(db, "relatives_update_link", {
    p_link_id: linkId,
    p_kinship: input.kinship,
    p_kinship_note: input.kinshipNote,
    p_legal: input.legal,
    p_financial: input.financial,
  });
}

/** O "$": torna este o responsável financeiro do jovem (o anterior deixa de ser; 069). */
export async function setFinancial(db: Db, linkId: string): Promise<void> {
  await rpc(db, "relatives_set_financial", { p_link_id: linkId });
}

/** Nome, associado e observações do familiar (valem para todos os jovens ligados a ele). */
export async function rename(
  db: Db,
  relativeId: string,
  name: string,
  relativeAssociateId: string | null,
  notes: string | null,
): Promise<void> {
  await rpc(db, "relatives_rename", {
    p_relative_id: relativeId,
    p_name: name,
    p_relative_associate_id: relativeAssociateId,
    p_notes: notes,
  });
}

/** Desfaz o vínculo; o familiar sem outro vínculo e sem situações é apagado. */
export async function unlink(db: Db, linkId: string): Promise<void> {
  await rpc(db, "relatives_unlink", { p_link_id: linkId });
}

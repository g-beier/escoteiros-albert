import { describe, expect, it } from "vitest";
import { deletedEntry, describeHistory, snapshotChanges, type AuditRow, type HistoryNames } from "./entry-history";

const names: HistoryNames = {
  accounts: new Map([
    ["acc-a", "A definir"],
    ["acc-cora", "Cora"],
  ]),
  paymentMethods: new Map([
    ["pix", "PIX"],
    ["din", "Dinheiro"],
  ]),
  categories: new Map([
    ["cat-1", "2.1 Material"],
    ["cat-2", "2.2 Transporte"],
  ]),
  associates: new Map([["ass-1", "Ana"]]),
};

const row = (action: string, details: Record<string, unknown>, id = 1): AuditRow => ({
  id,
  created_at: "2026-11-12T12:00:00Z",
  action,
  actor_email: "tes@escoteirosalbert.com.br",
  details,
});

const base = {
  entry_date: "2026-05-18",
  name: "Papelaria",
  account_id: "acc-a",
  payment_method_id: "pix",
  document: null,
  document_filed: false,
  total_cents: -3000,
  notes: null,
  splits: [{ category_id: "cat-1", amount_cents: -3000, description: "Cartolina", associate_id: null }],
};

describe("snapshotChanges", () => {
  it("lists changed fields with names instead of ids", () => {
    const changes = snapshotChanges(
      base,
      { ...base, account_id: "acc-cora", payment_method_id: "din", document_filed: true, notes: "Nota 12" },
      names,
    );
    expect(changes).toEqual([
      { label: "Conta", before: "A definir", after: "Cora" },
      { label: "Forma de pagamento", before: "PIX", after: "Dinheiro" },
      { label: "Documentos", before: "Pendente", after: "Arquivado" },
      { label: "Observações", before: "—", after: "Nota 12" },
    ]);
  });

  it("reports removed and added splits, ignoring reordering", () => {
    const two = [
      { category_id: "cat-1", amount_cents: -2000, description: "Cartolina", associate_id: null },
      { category_id: "cat-2", amount_cents: -1000, description: "Ônibus", associate_id: "ass-1" },
    ];
    expect(snapshotChanges({ ...base, splits: two }, { ...base, splits: [...two].reverse() }, names)).toEqual([]);
    expect(snapshotChanges(base, { ...base, splits: two }, names)).toEqual([
      { label: "Rateio removido", before: "2.1 Material · -R$ 30,00 · Cartolina" },
      { label: "Rateio incluído", after: "2.1 Material · -R$ 20,00 · Cartolina" },
      { label: "Rateio incluído", after: "2.2 Transporte · -R$ 10,00 · Ônibus · Ana" },
    ]);
  });
});

describe("describeHistory", () => {
  it("describes creation, account moves and reconciliation", () => {
    const items = describeHistory(
      [
        row(
          "ledger_entry.created",
          {
            entry_date: "2026-05-18",
            name: "Papelaria",
            account_id: "acc-a",
            payment_method_id: "pix",
            total_cents: -3000,
          },
          1,
        ),
        row("ledger_entry.account_changed", { from: "acc-a", to: "acc-cora", reason: "em lote" }, 2),
        row("reconciliation.linked", { statement_line_ids: ["l1"], ledger_entry_ids: ["e1"], amount_cents: -3000 }, 3),
        row("reconciliation.unlinked", { reason: "lançamento alterado (valor ou conta)" }, 4),
        { ...row("ledger_entry.document_filed", { filed: true }, 5), actor_email: null },
      ],
      names,
    );
    expect(items.map((item) => item.title)).toEqual([
      "Lançamento criado",
      "Conta alterada em lote",
      "Conciliado com o extrato",
      "Conciliação desfeita",
      "Documento arquivado",
    ]);
    expect(items[0].changes).toContainEqual({ label: "Nome do lançamento", after: "Papelaria" });
    expect(items[1].changes).toEqual([{ label: "Conta", before: "A definir", after: "Cora" }]);
    expect(items[3].changes).toEqual([{ label: "Motivo", after: "valor ou conta do lançamento alterados" }]);
    expect(items[4].actor).toBe("Sistema");
  });

  it("describes attachments", () => {
    const [added, removed] = describeHistory(
      [
        row("ledger_entry.attachment_added", { file_name: "nf.pdf" }),
        row("ledger_entry.attachment_removed", { file_name: "nf.pdf" }, 2),
      ],
      names,
    );
    expect(added).toMatchObject({ title: "Comprovante anexado", changes: [{ label: "Arquivo", after: "nf.pdf" }] });
    expect(removed).toMatchObject({ title: "Comprovante removido", changes: [{ label: "Arquivo", before: "nf.pdf" }] });
  });

  it("describes splits moved by a deleted category, with the names stored in the event", () => {
    const [item] = describeHistory(
      [
        row("ledger_entry.category_merged", {
          from: [
            { code: "2.2.2", name: "Acampamento de Grupo" },
            { code: "2.2.2.1", name: "Transporte" },
          ],
          to: { id: "x", code: "2.2", name: "Programa" },
          splits: 2,
        }),
      ],
      names,
    );
    expect(item).toMatchObject({
      title: "Rubrica excluída: rateios movidos",
      changes: [{ label: "Rubrica", before: "2.2.2 Acampamento de Grupo, 2.2.2.1 Transporte", after: "2.2 Programa" }],
    });
  });

  it("marks bulk changes (012): payment method, category of splits and filed documents", () => {
    const after = { ...base, payment_method_id: "din", splits: [{ ...base.splits[0], category_id: "cat-2" }] };
    const [edit, filed] = describeHistory(
      [
        row("ledger_entry.updated", { before: base, after, reason: "em lote" }),
        row("ledger_entry.document_filed", { filed: true, reason: "em lote" }, 2),
      ],
      names,
    );
    expect(edit.title).toBe("Lançamento alterado em lote");
    // Intl separa "R$" do número com espaço não separável
    expect(JSON.parse(JSON.stringify(edit.changes).replace(/\u00a0/g, " "))).toEqual([
      { label: "Forma de pagamento", before: "PIX", after: "Dinheiro" },
      { label: "Rateio removido", before: "2.1 Material · -R$ 30,00 · Cartolina" },
      { label: "Rateio incluído", after: "2.2 Transporte · -R$ 30,00 · Cartolina" },
    ]);
    expect(filed.title).toBe("Documento arquivado em lote");
  });

  it("marks an edit without differences", () => {
    expect(describeHistory([row("ledger_entry.updated", { before: base, after: base })], names)[0].title).toBe(
      "Lançamento salvo sem alterações",
    );
  });
});

describe("deletedEntry", () => {
  const row = (action: string, details: Record<string, unknown>) => ({
    id: 1,
    created_at: "2027-05-01T12:00:00Z",
    action,
    actor_email: "editor@example.org",
    details,
  });
  it("excluído: o snapshot de antes", () => {
    expect(deletedEntry([row("ledger_entry.deleted", { before: { name: "Oficina", total_cents: -8000 } })])).toEqual({
      reason: "excluido",
      at: "2027-05-01T12:00:00Z",
      actor: "editor@example.org",
      into: null,
      snapshot: { name: "Oficina", total_cents: -8000 },
    });
  });
  it("agrupado: o snapshot e o lançamento que ficou", () => {
    expect(deletedEntry([row("ledger_entry.merged", { into: "abc", snapshot: { name: "Oficina" } })])).toMatchObject({
      reason: "agrupado",
      into: "abc",
      snapshot: { name: "Oficina" },
    });
  });
  it("lançamento existente: nulo", () => {
    expect(deletedEntry([row("ledger_entry.created", {})])).toBeNull();
  });
});

describe("sinalizar para revisar (065)", () => {
  it("mostra o motivo, o anterior e o lote", () => {
    const [flagged, again, reviewed] = describeHistory(
      [
        row("ledger_entry.flagged", { reason: "valor não bate", was_reviewed: true }, 1),
        row("ledger_entry.flagged", { reason: "conferir extrato", previous_note: "valor não bate", bulk: true }, 2),
        row("ledger_entry.reviewed", { note: "conferir extrato" }, 3),
      ],
      names,
    ).sort((a, b) => a.id - b.id);
    expect(flagged).toMatchObject({
      title: "Sinalizado para revisar",
      changes: [{ label: "Motivo", after: "valor não bate" }],
    });
    expect(again).toMatchObject({
      title: "Sinalizado para revisar (em lote)",
      changes: [{ label: "Motivo", before: "valor não bate", after: "conferir extrato" }],
    });
    expect(reviewed).toMatchObject({
      title: "Marcado como revisado",
      changes: [{ label: "Motivo", before: "conferir extrato" }],
    });
  });

  it("revisão sem motivo não lista mudanças", () => {
    expect(describeHistory([row("ledger_entry.reviewed", {})], names)[0].changes).toEqual([]);
  });

  it("registra falha de exclusão em lote com o campo atualizado", () => {
    const [inReview, inNotes] = describeHistory(
      [
        row(
          "ledger_entry.delete_failed",
          {
            error: "Lançamento com recibo de doação nº 1/2026 emitido: cancele o recibo antes",
            field: "review_note",
            note: "Tentativa de exclusão em lote: Lançamento com recibo de doação nº 1/2026 emitido: cancele o recibo antes",
          },
          1,
        ),
        row(
          "ledger_entry.delete_failed",
          {
            error: "Este lançamento gerou dívida que já tem pagamento",
            field: "notes",
            note: "Tentativa de exclusão em lote: Este lançamento gerou dívida que já tem pagamento",
          },
          2,
        ),
      ],
      names,
    ).sort((a, b) => a.id - b.id);
    expect(inReview).toMatchObject({
      title: "Tentativa de exclusão em lote falhou",
      changes: [
        { label: "Motivo", after: "Lançamento com recibo de doação nº 1/2026 emitido: cancele o recibo antes" },
        {
          label: "Observação de revisão",
          after:
            "+ Tentativa de exclusão em lote: Lançamento com recibo de doação nº 1/2026 emitido: cancele o recibo antes",
        },
      ],
    });
    expect(inNotes).toMatchObject({
      title: "Tentativa de exclusão em lote falhou",
      changes: [
        { label: "Motivo", after: "Este lançamento gerou dívida que já tem pagamento" },
        {
          label: "Observações",
          after: "+ Tentativa de exclusão em lote: Este lançamento gerou dívida que já tem pagamento",
        },
      ],
    });
  });
});

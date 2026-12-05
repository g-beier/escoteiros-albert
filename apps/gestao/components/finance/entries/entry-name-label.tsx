import { HelpHint } from "@geas/ui/components/help-hint";
import { Label } from "@geas/ui/components/label";
import { ENTRY_NAME_HELP_LABEL, ENTRY_NAME_LABEL } from "@/lib/finance/entry-name";

/**
 * Rótulo do campo "Nome do lançamento" (`ledger_entries.name`) com o "?" que explica o que escrever. `detail` diz onde
 * fica o detalhe: no rateio (formulário completo) ou no campo Descrição (Registro rápido, sem rubricas).
 */
export function EntryNameLabel({ htmlFor, detail = "rateio" }: { htmlFor: string; detail?: "rateio" | "descricao" }) {
  return (
    <div className="flex items-center gap-1">
      <Label htmlFor={htmlFor}>{ENTRY_NAME_LABEL}</Label>
      <HelpHint label={ENTRY_NAME_HELP_LABEL}>
        <p>Descrição breve, como o lançamento aparece no extrato do banco: quem pagou ou recebeu, emitente da nota.</p>
        <p>
          {detail === "rateio"
            ? "O que foi pago ou recebido, em detalhe, vai na descrição de cada rubrica do rateio."
            : "O que foi pago ou recebido, em detalhe, vai em Descrição."}
        </p>
      </HelpHint>
    </div>
  );
}

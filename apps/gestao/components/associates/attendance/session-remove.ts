import { confirmAction } from "@geas/ui/components/confirm-dialog";

type Removable = { linked?: boolean; label: string | null; date: string };

/** Nome da ação, igual no menu de contexto, na barra da grade e na confirmação. */
export const removeSessionLabel = (linked?: boolean) => (linked ? "Retirar evento" : "Excluir lançamento");

/**
 * Confirmação única para tirar uma linha da Frequência dos adultos (grade, “Datas” e “Eventos”): o evento do Ações é
 * retirado e continua lá; o lançamento avulso é excluído.
 */
export function confirmRemoveSession({ linked, label, date }: Removable) {
  const what = `${label ? `${label} · ` : ""}${date}`;
  return confirmAction({
    title: linked ? `Retirar evento da frequência?` : `Excluir lançamento?`,
    description: `${what}. As marcas de frequência e as previsões da linha serão excluídas.${linked ? " O evento continua no Ações." : ""}`,
    confirmLabel: linked ? "Retirar" : "Excluir",
    destructive: true,
  });
}

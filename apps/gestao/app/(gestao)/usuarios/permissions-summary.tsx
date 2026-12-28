import { summarizePermissions } from "@/lib/permission-labels";
import { isPersonal } from "@/lib/permissions";

/** "Financeiro: tudo · Ações: só vê", e se mostra dados de pessoas. */
export function PermissionsSummary({ codes }: { codes: readonly string[] }) {
  const parts = summarizePermissions(codes);
  if (parts.length === 0) return <span className="text-xs text-muted-foreground">Nenhuma permissão</span>;
  return (
    <span className="text-xs text-muted-foreground">
      {parts.map(({ title, text }) => `${title}: ${text}`).join(" · ")}
      {codes.some(isPersonal) && ". Vê dados de pessoas."}
    </span>
  );
}

import { cn } from "@geas/ui/lib/utils";

/**
 * Caminho de divisão ("Diretoria › Armário › Outros"), com a última, a que diz onde está, em destaque. Sem espaço, quebra
 * linha em vez de cortar: reticências no meio do caminho escondem divisões e abrem um vão antes do "›".
 */
export function LocationPath({ path, className }: { path: string; className?: string }) {
  const cut = path.lastIndexOf(" › ") + 3;
  return (
    <span className={cn("min-w-0 [overflow-wrap:anywhere] whitespace-normal", className)}>
      {cut > 2 && <span className="text-muted-foreground">{path.slice(0, cut)}</span>}
      {path.slice(cut > 2 ? cut : 0)}
    </span>
  );
}

/** Data e hora de um registro: "18/12/2026 14:32", a hora mais discreta; `stacked` a põe embaixo. */
export function When({ date, time, stacked = false }: { date: string; time: string; stacked?: boolean }) {
  return (
    <span className="num whitespace-nowrap">
      {date} <span className={cn("text-muted-foreground", stacked && "block text-xs")}>{time}</span>
    </span>
  );
}

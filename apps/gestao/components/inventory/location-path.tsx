import { cn } from "@geas/ui/lib/utils";

/**
 * Caminho de divisão numa linha ("Diretoria › Armário › Outros"): sem espaço, as reticências comem o começo do caminho e a
 * última divisão (a que diz onde está) só encolhe depois; o caminho inteiro fica no `title`.
 */
export function LocationPath({ path, className }: { path: string; className?: string }) {
  const cut = path.lastIndexOf(" › ");
  const head = cut >= 0 ? path.slice(0, cut + 3) : "";
  const leaf = cut >= 0 ? path.slice(cut + 3) : path;
  return (
    <span className={cn("flex min-w-0 whitespace-nowrap", className)} title={path}>
      {head && <span className="min-w-0 shrink-[999] truncate text-muted-foreground">{head}</span>}
      <span className="min-w-0 truncate">{leaf}</span>
    </span>
  );
}

/** Data e hora de um registro: "18/12/2026 14:32", a hora mais discreta. */
export function When({ date, time }: { date: string; time: string }) {
  return (
    <span className="num whitespace-nowrap">
      {date} <span className="text-muted-foreground">{time}</span>
    </span>
  );
}

import { Badge } from "@geas/ui/components/badge";
import { issueLabels, lineLabel, needLabel, situationLabel } from "@/lib/associates/training";
import type { AdvisorIssue, TrainingLine, TrainingNeed } from "@/lib/associates/training";

/** Situação por linha/ramo, uma por linha: "Escotista · Lobinho  nível PRE - curso INT". */
export function LinesText({ lines }: { lines: TrainingLine[] }) {
  if (!lines.length) return <span className="text-muted-foreground">Sem registro</span>;
  return (
    <ul className="m-0 grid list-none gap-0.5 p-0">
      {lines.map((line) => (
        <li key={`${line.line}:${line.branch}`} className="flex flex-wrap gap-x-2">
          <span className="text-muted-foreground">{lineLabel(line)}</span>
          <span className="font-medium">{situationLabel(line)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Necessidades em sequência; as já realizadas ficam riscadas, como na planilha. */
export function NeedsText({ needs }: { needs: TrainingNeed[] }) {
  if (!needs.length) return <span className="text-muted-foreground">Nenhuma</span>;
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-0.5 p-0">
      {needs.map((need) => (
        <li key={need.id}>
          {need.done ? (
            <s className="text-muted-foreground">
              <span className="sr-only">Realizado: </span>
              {needLabel(need)}
            </s>
          ) : (
            <span className="font-medium">{needLabel(need)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function IssueBadges({ issues }: { issues: AdvisorIssue[] }) {
  return issues.map((issue) => (
    <Badge key={issue} variant="caution" size="md">
      {issueLabels[issue]}
    </Badge>
  ));
}

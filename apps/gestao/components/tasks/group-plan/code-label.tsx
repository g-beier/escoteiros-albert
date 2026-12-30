import { codeLines } from "@/lib/tasks/group-plan";

/** Código do indicador com os unidos a ele, em linhas de três: 127-128-129 e, embaixo, 131-132-133. */
export function CodeLabel({ code, merged }: { code: string; merged: readonly string[] }) {
  return (
    <span className="num whitespace-nowrap">
      {codeLines(code, merged).map((line, index, all) => (
        <span key={line} className="block">
          {line}
          {index < all.length - 1 && <span className="sr-only">-</span>}
        </span>
      ))}
    </span>
  );
}

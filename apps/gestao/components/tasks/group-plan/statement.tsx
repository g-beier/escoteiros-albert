import { parseStatement } from "@/lib/tasks/group-plan";

/** O enunciado da meta com os destaques: roxo e forte = quanto; sublinhado = o que será medido. */
export function Statement({ text }: { text: string }) {
  return (
    <span className="break-words whitespace-pre-line">
      {parseStatement(text).map((part, index) =>
        part.mark === "alvo" ? (
          <strong key={index} data-mark="alvo" className="font-semibold text-primary">
            {part.text}
          </strong>
        ) : part.mark === "medida" ? (
          <em
            key={index}
            data-mark="medida"
            className="font-medium not-italic underline decoration-primary/50 decoration-2 underline-offset-3"
          >
            {part.text}
          </em>
        ) : (
          part.text
        ),
      )}
    </span>
  );
}

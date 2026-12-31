import type { ComponentProps } from "react";

/** `next/link` na vitrine: um `<a>` que não sai da página (os endereços dos exemplos não existem aqui). */
export default function Link({
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- não chega ao <a>
  prefetch,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- idem
  scroll,
  onClick,
  ...props
}: ComponentProps<"a"> & { prefetch?: boolean | null; scroll?: boolean }) {
  return (
    <a
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (props.href?.startsWith("/")) event.preventDefault();
      }}
    />
  );
}

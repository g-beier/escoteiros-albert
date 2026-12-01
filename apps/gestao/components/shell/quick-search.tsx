"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { IconArrowRight, IconLoader2, IconSearch } from "@tabler/icons-react";
import { Input } from "@geas/ui/components/input";
import { buttonVariants } from "@geas/ui/components/button";
import { cn } from "@geas/ui/lib/utils";

/** Pausa depois da última tecla antes de buscar. */
const DELAY = 350;

const onConnection = (notify: () => void) => {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
};
/** Há conexão? (no servidor, sim). */
export const useOnline = () =>
  useSyncExternalStore(
    onConnection,
    () => navigator.onLine,
    () => true,
  );

/**
 * Busca do registro rápido: os resultados chegam enquanto se digita (a partir de 2 letras), na própria página
 * (`?q=`); o botão continua para quem prefere enviar (e funciona sem JavaScript, como formulário GET). Sem sinal (a
 * tela pode ter aberto do cache do aparelho), a busca espera a conexão: buscar recarregaria a tela a cada tecla.
 */
export function QuickSearch({
  defaultValue,
  label,
  placeholder,
}: {
  defaultValue: string;
  label: string;
  placeholder: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(defaultValue);
  const [pending, startTransition] = useTransition();
  const sent = useRef(defaultValue.trim());
  const online = useOnline();

  useEffect(() => {
    const query = value.trim();
    if (!online || query === sent.current || (query.length > 0 && query.length < 2)) return;
    const timer = setTimeout(() => {
      sent.current = query;
      startTransition(() =>
        router.replace(query ? `${pathname}?q=${encodeURIComponent(query)}` : pathname, { scroll: false }),
      );
    }, DELAY);
    return () => clearTimeout(timer);
  }, [value, pathname, router, online]);

  return (
    <div className="grid gap-1.5">
      <form
        action={pathname}
        className="flex gap-2"
        role="search"
        onSubmit={(event) => {
          if (!navigator.onLine) event.preventDefault();
        }}
      >
        <div className="relative flex-1">
          {pending ? (
            <IconLoader2
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground motion-reduce:animate-none"
              aria-hidden
            />
          ) : (
            <IconSearch
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
          )}
          <Input
            id="q"
            name="q"
            type="search"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            aria-label={label}
            placeholder={placeholder}
            autoComplete="off"
            enterKeyHint="search"
            className="h-11 pl-9 text-base [&::-webkit-search-cancel-button]:appearance-none"
          />
        </div>
        {/* Os resultados já vêm enquanto se digita: o botão é só o atalho de enviar, um ícone. */}
        <button
          type="submit"
          aria-label="Buscar"
          title="Buscar"
          className={cn(buttonVariants({ size: "icon-lg" }), "size-11 shrink-0")}
        >
          <IconArrowRight className="size-5" aria-hidden />
        </button>
      </form>
      {!online && (
        <p role="status" className="m-0 text-xs text-muted-foreground">
          Sem sinal: a busca volta com a conexão. Lançamento, material novo e associado novo funcionam e vão para a
          fila.
        </p>
      )}
    </div>
  );
}

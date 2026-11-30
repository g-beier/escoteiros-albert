"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { IconLoader2, IconSearch } from "@tabler/icons-react";
import { Input } from "@geas/ui/components/input";
import { buttonVariants } from "@geas/ui/components/button";
import { cn } from "@geas/ui/lib/utils";

/** Pausa depois da última tecla antes de buscar. */
const DELAY = 350;

/**
 * Busca do registro rápido: os resultados chegam enquanto se digita (a partir de 2 letras); o botão continua
 * para quem prefere enviar (e funciona sem JavaScript, como formulário GET).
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

  useEffect(() => {
    const query = value.trim();
    if (query === sent.current || (query.length > 0 && query.length < 2)) return;
    const timer = setTimeout(() => {
      sent.current = query;
      startTransition(() =>
        router.replace(query ? `${pathname}?q=${encodeURIComponent(query)}` : pathname, { scroll: false }),
      );
    }, DELAY);
    return () => clearTimeout(timer);
  }, [value, pathname, router]);

  return (
    <form action={pathname} className="flex gap-2" role="search">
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
          className="h-11 pl-9 text-base"
        />
      </div>
      <button type="submit" className={cn(buttonVariants({ size: "lg" }), "h-11 text-sm")}>
        Buscar
      </button>
    </form>
  );
}

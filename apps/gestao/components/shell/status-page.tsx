import type { ReactNode } from "react";
import { PageBody, PageHeader, type Crumb } from "@geas/ui";
import { Link } from "@geas/ui/components/link";
import { buttonVariants } from "@geas/ui/components/button";
import { BrandMosaic, type MosaicState } from "@/components/shell/brand-mosaic";
import { CurrentPath } from "@/components/shell/current-path";

/** Módulos com tela própria de erro e de "não encontrada": nome (com artigo, para as frases) e raiz. */
export const STATUS_MODULES = {
  financeiro: { name: "Financeiro", of: "do Financeiro", to: "ao Financeiro", href: "/financeiro" },
  inventario: { name: "Inventário", of: "do Inventário", to: "ao Inventário", href: "/inventario" },
  associados: { name: "Associados", of: "do Associados", to: "ao Associados", href: "/associados" },
  acoes: { name: "Ações", of: "das Ações", to: "às Ações", href: "/acoes" },
} as const;
export type StatusModule = keyof typeof STATUS_MODULES;

/** Situação mostrada no cartão, com o código que o mosaico desenha. */
const SITUATION: Record<MosaicState, { code: string; label: string }> = {
  faltando: { code: "404", label: "Página não encontrada" },
  "fora-do-lugar": { code: "500", label: "Falha ao carregar" },
  "de-fora": { code: "403", label: "Acesso não liberado" },
};

/**
 * Tela de erro, de página não encontrada ou sem acesso. No alto, o caminho e o título, como em toda tela; no meio,
 * o código escrito com as formas da marca (`BrandMosaic`), com as peças que caíram; embaixo, um cartão com o porquê
 * e o que fazer, a ficha (situação, endereço e, num erro do servidor, o código que o administrador procura nos
 * registros) e as saídas: secundárias primeiro, no máximo uma principal. Lê de cima para baixo, por isso as saídas
 * vêm depois do texto e não à direita do título, como nas outras telas.
 */
export function StatusPage({
  state,
  title,
  description,
  crumbs,
  actions,
  code,
}: {
  state: MosaicState;
  title: string;
  description: ReactNode;
  crumbs?: Crumb[];
  actions: ReactNode;
  code?: string;
}) {
  const situation = SITUATION[state];
  return (
    <PageBody width="compact" className="sm:pt-8">
      <PageHeader title={title} crumbs={crumbs} />
      <div className="grid place-items-center pt-6 pb-3 sm:pt-10">
        <BrandMosaic state={state} className="[--tile:1.5rem] min-[400px]:[--tile:1.75rem] sm:[--tile:2.25rem]" />
      </div>
      <section aria-label="Detalhes" className="grid gap-4 surface p-4 sm:p-5">
        {/* a explicação é o conteúdo da tela: corpo de texto, não a legenda miúda do cabeçalho */}
        <p className="m-0 max-w-prose text-sm/relaxed text-pretty text-muted-foreground">{description}</p>
        <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1.5 border-l-0 text-xs">
          <dt className="text-muted-foreground">Situação</dt>
          <dd className="m-0">
            <span className="num font-semibold">{situation.code}</span> · {situation.label}
          </dd>
          <dt className="text-muted-foreground">Endereço</dt>
          <dd className="m-0">
            <CurrentPath />
          </dd>
          {code && (
            <>
              <dt className="text-muted-foreground">Código do erro</dt>
              <dd className="m-0">
                <span className="num select-all">{code}</span>
                <span className="text-muted-foreground"> · informe ao administrador</span>
              </dd>
            </>
          )}
        </dl>
        <div className="flex flex-wrap gap-2 border-t pt-4">{actions}</div>
      </section>
    </PageBody>
  );
}

const LINK_OUTLINE = buttonVariants({ variant: "outline", size: "lg" });
const LINK_PRIMARY = buttonVariants({ size: "lg" });

/** Saída para o Início (secundária, ou a principal quando não há módulo). */
export function HomeLink({ primary = false }: { primary?: boolean }) {
  return (
    <Link href="/" className={primary ? LINK_PRIMARY : LINK_OUTLINE}>
      Ir para o Início
    </Link>
  );
}

/** Saída para a raiz do módulo. */
export function ModuleLink({ module, primary = false }: { module: StatusModule; primary?: boolean }) {
  const info = STATUS_MODULES[module];
  return (
    <Link href={info.href} className={primary ? LINK_PRIMARY : LINK_OUTLINE}>
      Voltar {info.to}
    </Link>
  );
}

/**
 * "Não encontrada" dentro de um módulo. `notFound()` também responde a telas que o papel da pessoa não abre
 * (por exemplo, Configurações para quem é Consulta), então o texto cobre os três casos sem acusar ninguém.
 */
export function ModuleNotFound({ module }: { module: StatusModule }) {
  const info = STATUS_MODULES[module];
  return (
    <StatusPage
      state="faltando"
      title="Página não encontrada"
      crumbs={[{ label: info.name, href: info.href }, { label: "Não encontrada" }]}
      description={
        <>
          O registro pode ter sido excluído, o endereço pode estar incompleto ou esta tela pode não estar liberada para
          o seu papel {info.of}. Se você chegou aqui por um link do Gestão, avise um administrador {info.of}.
        </>
      }
      actions={
        <>
          <HomeLink />
          <ModuleLink module={module} primary />
        </>
      }
    />
  );
}

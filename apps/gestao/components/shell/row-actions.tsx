"use client";

import { cloneElement, Fragment, useState, type ReactElement, type ReactNode, useEffect, useRef } from "react";
import { IconDots } from "@tabler/icons-react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@geas/ui/components/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@geas/ui/components/dropdown-menu";
import { Link } from "@geas/ui/components/link";

/**
 * Ações de uma linha (ou célula), descritas uma vez e mostradas em dois lugares: o botão ⋯ (o caminho de sempre, que
 * funciona no toque e no teclado) e o clique direito na linha (atalho no computador). O menu de contexto nunca é o
 * único caminho para uma ação.
 */
export type RowAction = {
  label: ReactNode;
  onSelect?: () => void;
  href?: string;
  destructive?: boolean;
  disabled?: boolean;
};

/** Grupos de ações, separados por uma linha; `false`/`null` somem (ações que dependem de permissão ou estado). */
export type RowActionGroups = (RowAction | false | null | undefined | "")[][];

const clean = (groups: RowActionGroups) =>
  groups.map((group) => group.filter((a): a is RowAction => Boolean(a))).filter((group) => group.length > 0);

function Items({ groups, kind }: { groups: RowActionGroups; kind: "dropdown" | "context" }) {
  const [Group, Item, Separator] =
    kind === "dropdown"
      ? [DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator]
      : [ContextMenuGroup, ContextMenuItem, ContextMenuSeparator];
  return clean(groups).map((group, index) => (
    <Fragment key={index}>
      {index > 0 && <Separator />}
      <Group>
        {group.map((action, i) => (
          <Item
            key={i}
            variant={action.destructive ? "destructive" : "default"}
            disabled={action.disabled}
            onClick={action.onSelect}
            render={action.href ? <Link href={action.href} /> : undefined}
          >
            {action.label}
          </Item>
        ))}
      </Group>
    </Fragment>
  ));
}

/**
 * Botão ⋯ com as ações da linha. O menu só é montado no primeiro uso: numa lista longa são centenas de botões, e o menu
 * fechado custava dezenas de hooks por linha no servidor e na hidratação.
 */
export function RowActionsButton({
  groups,
  label,
  defaultOpen,
}: {
  groups: RowActionGroups;
  /** Nome acessível do botão, ex.: "Mais ações do lote em Sede › Almoxarifado". */
  label: string;
  defaultOpen?: boolean;
}) {
  const [mounted, setMounted] = useState(Boolean(defaultOpen));
  if (!clean(groups).length) return null;
  if (!mounted)
    return (
      <button
        type="button"
        className="dots-button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={false}
        onClick={() => setMounted(true)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          setMounted(true);
        }}
      >
        <IconDots />
      </button>
    );
  return (
    <DropdownMenu defaultOpen>
      <DropdownMenuTrigger
        render={
          <button type="button" className="dots-button" aria-label={label}>
            <IconDots />
          </button>
        }
      />
      <DropdownMenuContent align="end">
        <Items groups={groups} kind="dropdown" />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Campo ou link: o clique direito ali fica com o navegador (colar, nova aba…). */
/** Tempo do toque longo, o mesmo da biblioteca. */
const HOLD_MS = 500;
const NATIVE_MENU = "input, textarea, select, [contenteditable=''], [contenteditable='true'], a[href]";

/**
 * Texto copiável (`data-copy`) com uma seleção dentro dele: quem selecionou quer copiar, então o clique direito fica
 * com o navegador (Copiar). Sem seleção, o mesmo clique abre o menu da linha, como em qualquer outro ponto dela.
 */
function selectedCopyText(target: Element) {
  const copy = target.closest("[data-copy]");
  const selection = window.getSelection();
  if (!copy || !selection || selection.isCollapsed || !selection.rangeCount) return false;
  return selection.getRangeAt(0).intersectsNode(copy);
}

/**
 * Clique direito em `render` (a linha da tabela, a célula) abre as mesmas ações. Sem ações, só devolve o elemento.
 * Com o teclado ou no toque, use o botão ⋯ (`RowActionsButton`) da mesma linha.
 */
export function RowContextMenu({
  groups,
  render,
  includeLinks = false,
  children,
}: {
  groups: RowActionGroups;
  /** Faz links da linha abrirem o menu de ações no clique direito. */
  includeLinks?: boolean;
  render: ReactElement<Record<string, unknown>>;
  children?: ReactNode;
}) {
  if (!clean(groups).length) {
    return cloneElement(render, undefined, children);
  }
  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={render}
        onContextMenu={(event) => {
          const element = event.target as Element;
          const target = element.closest(NATIVE_MENU);
          // Com `includeLinks`, o link abre o menu da linha; um texto copiável selecionado fica com o navegador.
          if (selectedCopyText(element) || (target && !(includeLinks && target.matches("a[href]"))))
            event.preventBaseUIHandler();
        }}
      >
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent>
        <Items groups={groups} kind="context" />
      </ContextMenuContent>
    </ContextMenu>
  );
}

/**
 * Um só menu de contexto para uma grade inteira (centenas de células: um menu por célula pesaria). O clique direito
 * numa célula marcada com `attr` (ex.: `data-fee-cell="<id>:<mês>"`) pede as ações dela a `groupsFor`; fora das
 * células, ou sem ações, fica o menu do navegador. As mesmas ações continuam no clique normal da célula.
 */
export function DelegatedContextMenu({
  attr,
  groupsFor,
  render,
  children,
}: {
  attr: string;
  groupsFor: (value: string) => RowActionGroups;
  render: ReactElement<Record<string, unknown>>;
  children?: ReactNode;
}) {
  const [groups, setGroups] = useState<RowAction[][]>([]);
  // Toque longo: o da biblioteca abre o menu sem passar por `onContextMenu`, com as ações da célula anterior (ou vazio).
  // Aqui ele vira um clique direito no mesmo ponto; onde o navegador já manda o dele (Android), vale o primeiro.
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const heldAt = useRef(-Infinity);
  const held = useRef(false);
  const release = () => {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  };
  useEffect(() => release, []);
  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={render}
        onTouchStart={(event) => {
          event.preventBaseUIHandler();
          release();
          held.current = false;
          if (event.touches.length !== 1) return;
          const { clientX: x, clientY: y } = event.touches[0];
          const target = event.target as Element;
          const timer = setTimeout(() => {
            hold.current = null;
            held.current = true;
            const init = { bubbles: true, cancelable: true, button: 2, clientX: x, clientY: y };
            target.dispatchEvent(new MouseEvent("contextmenu", init));
          }, HOLD_MS);
          hold.current = { timer, x, y };
        }}
        onTouchMove={(event) => {
          const touch = event.touches[0];
          const from = hold.current;
          if (from && (Math.abs(touch.clientX - from.x) > 10 || Math.abs(touch.clientY - from.y) > 10)) release();
        }}
        onTouchEnd={(event) => {
          release();
          // sem isto, o clique que o navegador emula ao soltar o dedo fecharia o menu recém-aberto
          if (held.current && event.cancelable) event.preventDefault();
          held.current = false;
        }}
        onTouchCancel={release}
        onContextMenu={(event) => {
          release();
          if (event.isTrusted && event.timeStamp - heldAt.current < 1000) {
            event.preventDefault();
            event.preventBaseUIHandler();
            return;
          }
          if (!event.isTrusted) heldAt.current = event.timeStamp;
          const target = event.target as Element;
          const cell = target.closest(NATIVE_MENU) || selectedCopyText(target) ? null : target.closest(`[${attr}]`);
          const next = cell ? clean(groupsFor(cell.getAttribute(attr) ?? "")) : [];
          if (!next.length) {
            event.preventBaseUIHandler();
            return;
          }
          setGroups(next);
        }}
      >
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent>
        <Items groups={groups} kind="context" />
      </ContextMenuContent>
    </ContextMenu>
  );
}

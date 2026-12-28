"use client";

import { IconSearch } from "@tabler/icons-react";
import { HeaderPanel } from "@geas/ui/components/header-panel";
import { GlobalSearch } from "@/components/shell/global-search";
import type { ScreenLink } from "@/lib/navigation";

/** Busca geral no cabeçalho: o botão abre o painel com o campo em foco e os resultados embaixo. */
export function HeaderSearch({ screens }: { screens: ScreenLink[] }) {
  return (
    <HeaderPanel
      buttonClassName="geas-header__search"
      label="Buscar no Gestão"
      button={() => (
        <>
          <IconSearch size={18} aria-hidden />
          <span>Buscar no Gestão</span>
        </>
      )}
    >
      {(close) => (
        <div className="geas-header__search-box">
          <GlobalSearch inline screens={screens} onNavigate={close} />
        </div>
      )}
    </HeaderPanel>
  );
}

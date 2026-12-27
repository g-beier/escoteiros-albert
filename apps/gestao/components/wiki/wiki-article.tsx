"use client";

import { useState, type MouseEvent } from "react";
import { Dialog, DialogContent, DialogTitle } from "@geas/ui/components/dialog";

type Zoom = { src: string; alt: string; width: number; height: number };

/** Texto do artigo (HTML de `renderPop`, sem HTML cru). O clique numa imagem a amplia na própria página. */
export function WikiArticle({ html }: { html: string }) {
  const [zoom, setZoom] = useState<Zoom | null>(null);
  const [open, setOpen] = useState(false);

  const onClick = (event: MouseEvent<HTMLElement>) => {
    // com Ctrl/⌘/Shift, o link abre a imagem em outra aba, como qualquer outro
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    const image = (event.target as Element).closest(".geas-prose__figure a")?.querySelector("img");
    if (!image) return;
    event.preventDefault();
    const size = (name: "width" | "height") => Number(image.getAttribute(name));
    setZoom({ src: image.src, alt: image.alt, width: size("width"), height: size("height") });
    setOpen(true);
  };

  return (
    <>
      <article className="geas-prose mt-8" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
      <Dialog open={open} onOpenChange={setOpen} confirmDiscard={false}>
        <DialogContent className="w-max lg:max-w-[calc(100vw-4rem)]">
          <DialogTitle>Imagem ampliada</DialogTitle>
          {zoom && (
            // no celular, a imagem larga fica no tamanho da tela fotografada e rola para o lado
            <div className="overflow-x-auto">
              {/* eslint-disable-next-line @next/next/no-img-element -- já sai no tamanho certo e exige sessão */}
              <img
                src={zoom.src}
                alt={zoom.alt}
                className="mx-auto h-auto max-w-full"
                style={{
                  width: `min(${zoom.width * 1.5}px, (100dvh - 8rem) * ${zoom.width / zoom.height})`,
                  minWidth: zoom.width > 600 ? zoom.width : undefined,
                }}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

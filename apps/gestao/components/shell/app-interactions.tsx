"use client";

import { useEffect } from "react";

const NATIVE_MENU =
  "input, textarea, select, [contenteditable]:not([contenteditable='false']), a[href], [data-native-context-menu], .select-text, .select-all";

export function AppInteractions() {
  useEffect(() => {
    function suppressBrowserMenu(event: MouseEvent) {
      const target = event.target;
      if (event.defaultPrevented || (target instanceof Element && target.closest(NATIVE_MENU))) return;
      event.preventDefault();
    }

    // Os menus de contexto do Gestão recebem o evento antes deste listener.
    document.addEventListener("contextmenu", suppressBrowserMenu);
    return () => document.removeEventListener("contextmenu", suppressBrowserMenu);
  }, []);

  return null;
}

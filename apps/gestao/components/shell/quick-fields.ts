/**
 * Campos do registro rápido (telas de celular): todos com 44px de altura e texto de 16px, inclusive seletores e
 * datas, para o toque e sem o zoom do iOS. Vai no contêiner do formulário; os componentes continuam os de sempre.
 */
export const QUICK_FIELDS = [
  "[&_[data-slot=input]]:h-11! [&_[data-slot=input]]:text-base!",
  "[&_[data-slot=input-group]]:h-11! [&_[data-slot=input-group]_input]:text-base!",
  "[&_[data-slot=select-trigger]]:h-11! [&_[data-slot=select-trigger]]:w-full [&_[data-slot=select-trigger]]:text-base!",
  "[&_[data-slot=textarea]]:text-base!",
].join(" ");

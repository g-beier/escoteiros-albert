"use client";

import { useState, type ComponentProps } from "react";
import { Input } from "@geas/ui/components/input";
import { maskCnpj, maskCpf, maskDocument } from "@/lib/finance/receipts";

const MASKS = {
  cpf: { mask: maskCpf, placeholder: "000.000.000-00", maxLength: 14 },
  cnpj: { mask: maskCnpj, placeholder: "00.000.000/0000-00", maxLength: 18 },
  // até 11 dígitos, CPF; a partir do 12º, CNPJ
  "cpf-cnpj": { mask: maskDocument, placeholder: "CPF ou CNPJ", maxLength: 18 },
} as const;

/** CPF e/ou CNPJ com máscara ao digitar; colar com ou sem pontuação também funciona. */
export function DocumentInput({
  accept,
  defaultValue = "",
  ...props
}: Omit<ComponentProps<typeof Input>, "value" | "onChange" | "defaultValue"> & {
  accept: keyof typeof MASKS;
  defaultValue?: string;
}) {
  const { mask, placeholder, maxLength } = MASKS[accept];
  const [value, setValue] = useState(() => mask(defaultValue));
  return (
    <Input
      {...props}
      value={value}
      onChange={(event) => setValue(mask(event.target.value))}
      inputMode="numeric"
      autoComplete="off"
      placeholder={placeholder}
      maxLength={maxLength}
    />
  );
}

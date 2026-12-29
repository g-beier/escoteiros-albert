"use client";

import {
  createContext,
  startTransition,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
} from "react";
import { toast } from "sonner";
import { clearFieldErrors, findControl, markFieldError } from "@geas/ui/lib/field-error";
import { liveValidation, type Validate } from "@geas/ui/lib/live-validation";
import { LiveFormContext } from "@geas/ui/lib/text-limit";

type Props = Omit<ComponentProps<"form">, "action" | "onSubmit"> & {
  /** Ação de `useActionState` (ou qualquer função que receba o FormData). */
  action: (formData: FormData) => void;
  /**
   * Resultado da ação (o estado de `useActionState`). Quando muda e não traz `error`, o formulário é limpo, como o
   * `<form action>` faz; com erro, os campos ficam como estavam. Sem `result`, nunca limpa. Erro com `field` (nome
   * do campo) fica no próprio campo, que recebe o foco (ver `useFieldError`).
   */
  result?: { error?: string; field?: string } | null;
  /** Regras entre campos, conferidas ao digitar e antes de enviar (além de `required`, limites e tipos). */
  validate?: Validate;
};

type Invalid = { field: string; message: string } | null;
const FieldErrorContext = createContext<{ invalid: Invalid; clear: (field: string) => void }>({
  invalid: null,
  clear: () => {},
});

/**
 * Erro do campo `name` vindo da última ação (ou undefined), e `clear` para tirá-lo quando a pessoa muda o valor.
 * Mudanças em `<input>`/`<textarea>` com esse `name` já limpam sozinhas; controles próprios (seletores, grupos de
 * opções) chamam `clear`. O contêiner do campo leva `data-field={name}`, para o foco ir até ele.
 */
export function useFieldError(name?: string) {
  const { invalid, clear } = useContext(FieldErrorContext);
  return {
    error: name && invalid?.field === name ? invalid.message : undefined,
    clear: () => name && clear(name),
  };
}

/**
 * Formulário de Server Action que não perde o que foi digitado quando a ação devolve erro. O `<form action>` do
 * React 19 limpa os campos não controlados ao fim de toda ação, mesmo com erro; aqui o envio passa por `onSubmit`
 * (sem o reset automático, com o mesmo `pending` de `useActionState`) e só limpa depois de um resultado sem erro.
 * O botão que enviou vai junto no FormData (`name`/`value`).
 *
 * Confere os campos enquanto a pessoa preenche (`lib/live-validation.ts`) e não envia com erro na tela; um botão com
 * `formNoValidate` (apagar) envia assim mesmo. O erro que só o servidor conhece chega por `result`.
 */
export function ActionForm({ action, result, validate, onChange, ...props }: Props) {
  const ref = useRef<HTMLFormElement>(null);
  const live = useRef<ReturnType<typeof liveValidation> | null>(null);
  const rules = useRef(validate);
  useEffect(() => {
    rules.current = validate;
  }, [validate]);
  useEffect(() => {
    if (!ref.current) return;
    const current = liveValidation(ref.current, () => rules.current);
    live.current = current;
    return () => current.destroy();
  }, []);
  const previous = useRef(result);
  // Erro de campo derivado do resultado (sem estado espelhado); só guarda qual erro a pessoa já tirou ao editar.
  const fromResult: Invalid = result?.error && result.field ? { field: result.field, message: result.error } : null;
  const [dismissed, setDismissed] = useState<{ result: Props["result"]; field: string } | null>(null);
  const invalid =
    fromResult && !(dismissed?.result === result && dismissed?.field === fromResult.field) ? fromResult : null;
  useEffect(() => {
    if (result === previous.current) return;
    previous.current = result;
    if (result && !result.error) {
      ref.current?.reset();
      live.current?.clear();
    }
    const next = result?.error && result.field ? { field: result.field, message: result.error } : null;
    if (!next) {
      clearFieldErrors(ref.current);
      return;
    }
    // Campo que mostra o próprio erro (useFieldError, contêiner `data-field`): só o foco.
    const box = ref.current?.querySelector<HTMLElement>(`[data-field="${CSS.escape(next.field)}"][data-field-managed]`);
    if (box) {
      (findControl(ref.current!, next.field)?.control ?? box.querySelector<HTMLElement>("button, [tabindex]"))?.focus();
      return;
    }
    // Qualquer outro campo: marcado pelo name; sem o campo na tela, o erro vira toast (nunca some calado).
    if (!markFieldError(ref.current, next.field, next.message)) toast.error(next.message);
  }, [result]);
  // Campo que mostra o próprio erro: a mensagem é dele; a borda vermelha, daqui.
  const invalidField = invalid?.field;
  useEffect(() => {
    if (!invalidField || !ref.current) return;
    const control = findControl(ref.current, invalidField)?.control;
    if (!control || control.hasAttribute("aria-invalid")) return;
    control.setAttribute("aria-invalid", "true");
    return () => control.removeAttribute("aria-invalid");
  }, [invalidField]);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const skip = submitter instanceof HTMLButtonElement && submitter.formNoValidate;
    if (!skip && live.current && !live.current.check()) return;
    const data = new FormData(
      event.currentTarget,
      submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement ? submitter : null,
    );
    startTransition(() => action(data));
  };
  const clear = (field: string) => {
    if (invalid?.field === field) setDismissed({ result, field });
  };
  return (
    <FieldErrorContext.Provider value={{ invalid, clear }}>
      <LiveFormContext.Provider value={true}>
        <form
          ref={ref}
          noValidate
          {...props}
          onChange={(event) => {
            const name = (event.target as unknown as { name?: string }).name;
            if (name) clear(name);
            onChange?.(event);
          }}
          onSubmit={submit}
        />
      </LiveFormContext.Provider>
    </FieldErrorContext.Provider>
  );
}

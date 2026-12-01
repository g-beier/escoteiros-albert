/**
 * Erro de validação no próprio campo, em qualquer formulário: acha o controle pelo `name` (ou pelo contêiner
 * `data-field`), marca `aria-invalid` (borda vermelha dos componentes), escreve a mensagem logo abaixo (ligada por
 * `aria-describedby`) e leva o foco até ele. Some quando a pessoa mexe no campo ou quando outro erro chega.
 * Usado pelo ActionForm e pelos formulários que chamam a action por conta própria (lançamento, dívida…).
 */

const ERROR_ATTR = "data-form-error";
const INVALID_ATTR = "data-form-invalid";
const CONTROLS =
  'input:not([type=hidden]), textarea, select, [data-slot="select-trigger"], [role="combobox"], [role="radiogroup"], [role="checkbox"], [role="radio"], button';

const escape = (value: string) => (typeof CSS !== "undefined" ? CSS.escape(value) : value);

/** Para formulários controlados (sem `name`): qual `id` de controle mostra o erro de cada campo da action. */
export type FieldIds = (field: string) => string | undefined;

/**
 * Controle visível do campo `field`: pelo `id` (FieldIds), dentro do contêiner `data-field`, pelo `name` ou ao lado
 * do campo oculto.
 */
function findControl(
  form: HTMLElement,
  field: string,
  ids?: FieldIds,
): { control: HTMLElement; box: HTMLElement | null } | null {
  const id = ids?.(field);
  const byId = id ? form.querySelector<HTMLElement>(`#${escape(id)}`) : null;
  if (byId) return { control: byId, box: null };
  const box = form.querySelector<HTMLElement>(`[data-field="${escape(field)}"]`);
  if (box) {
    const control = box.querySelector<HTMLElement>(CONTROLS);
    return control ? { control, box } : null;
  }
  const named = form.querySelector<HTMLElement>(`[name="${escape(field)}"]`);
  if (!named) return null;
  if (named instanceof HTMLInputElement && named.type === "hidden") {
    // Seletores e grupos guardam o valor num campo oculto ao lado do controle visível.
    const control = named.parentElement?.querySelector<HTMLElement>(CONTROLS);
    return control ? { control, box: null } : null;
  }
  return { control: named, box: null };
}

/** Tira as marcas de erro deixadas por `markFieldError` neste formulário. */
export function clearFieldErrors(form: HTMLElement | null) {
  if (!form) return;
  form.querySelectorAll(`[${ERROR_ATTR}]`).forEach((node) => node.remove());
  form.querySelectorAll<HTMLElement>(`[${INVALID_ATTR}]`).forEach((control) => {
    control.removeAttribute("aria-invalid");
    const describedBy = control.getAttribute(INVALID_ATTR);
    if (describedBy) control.setAttribute("aria-describedby", describedBy);
    else control.removeAttribute("aria-describedby");
    control.removeAttribute(INVALID_ATTR);
  });
}

/**
 * Mostra `message` no campo `field` do formulário. Devolve false quando a tela não tem esse campo (aí quem chama
 * mostra o erro de outro jeito, como um toast).
 */
export function markFieldError(form: HTMLElement | null, field: string, message: string, ids?: FieldIds) {
  clearFieldErrors(form);
  if (!form) return false;
  const found = findControl(form, field, ids);
  if (!found) return false;
  const { control, box } = found;
  const id = `form-error-${field.replace(/[^\w-]/g, "-")}`;
  const previous = control.getAttribute("aria-describedby") ?? "";
  control.setAttribute(INVALID_ATTR, previous);
  control.setAttribute("aria-invalid", "true");
  control.setAttribute("aria-describedby", `${previous} ${id}`.trim());

  const note = document.createElement("p");
  note.id = id;
  note.setAttribute(ERROR_ATTR, "");
  note.className = "m-0 mt-1.5 text-xs font-medium text-destructive";
  note.textContent = message;
  if (box) box.append(note);
  else (control.closest('[data-slot="input-group"]') ?? control).insertAdjacentElement("afterend", note);

  // Some ao mexer no campo (digitar, escolher, clicar no seletor); Tab só passa por ele.
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Tab" && event.key !== "Shift") clear();
  };
  const clear = () => {
    clearFieldErrors(form);
    for (const type of ["input", "change", "pointerdown"]) control.removeEventListener(type, clear);
    control.removeEventListener("keydown", onKey);
  };
  for (const type of ["input", "change", "pointerdown"]) control.addEventListener(type, clear);
  control.addEventListener("keydown", onKey);

  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  control.focus({ preventScroll: true });
  control.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
  return true;
}

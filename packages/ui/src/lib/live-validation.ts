/**
 * Validação enquanto a pessoa preenche, usada pelo ActionForm. Substitui os balões do navegador (o formulário é
 * `noValidate`) por mensagens no próprio campo, e segue o ritmo de quem digita:
 *
 * - texto além do limite e valores que se contradizem (fim antes do início): logo depois de uma pausa na digitação;
 * - campo vazio, link ou número fora do formato: pouco depois de sair do campo, e só se a pessoa mexeu nele (passar
 *   com Tab não acusa nada; voltar ao campo a tempo cancela);
 * - um erro que já está na tela some no instante em que é corrigido;
 * - ao enviar: todos de uma vez, com o foco no primeiro.
 */

import { findControl } from "@geas/ui/lib/field-error";

export type Issue = {
  /** `name` do campo, ou o `data-field` do contêiner. */
  field: string;
  /** Em campos repetidos (uma linha por parte, etapa…), qual deles. */
  index?: number;
  message: string;
  /** Falta preencher (só acusa ao sair do campo ou ao enviar); sem isto, é uma contradição (acusa na pausa). */
  missing?: boolean;
};
/** Regras do formulário que o HTML não sabe dizer (datas em ordem, "escolha alguém ou marque a definir"). */
export type Validate = (data: FormData) => Issue[];

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Found = { message: string; missing: boolean };

const TYPING_PAUSE = 600;
const LEAVING_PAUSE = 700;
const NOTE = "data-issue";
const COUNTER = "data-counter";

const isControl = (node: unknown): node is Control =>
  node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement || node instanceof HTMLSelectElement;

/** Quantos caracteres antes do limite o contador aparece: 5 num nome curto (24), no máximo 50 num texto longo. */
export const counterMargin = (limit: number) => Math.min(50, Math.max(5, Math.round(limit * 0.2)));

export function overLimitMessage(length: number, limit: number) {
  const over = length - limit;
  return `${over} ${over === 1 ? "caractere" : "caracteres"} a mais: o limite é ${limit.toLocaleString("pt-BR")}.`;
}

/** Tamanho como o servidor conta: sem espaços nas pontas, e a quebra de linha enviada como dois caracteres. */
export const sentLength = (value: string) => value.trim().replace(/\r?\n/g, "\r\n").length;

const limitOf = (control: Control) => Number(control.dataset.limit) || 0;

/** O que o próprio campo diz de errado (limite, obrigatório, tipo, mínimo e máximo). */
function ownIssue(control: Control): Found | null {
  const limit = limitOf(control);
  if (limit) {
    const length = sentLength(control.value);
    if (length > limit) return { message: overLimitMessage(length, limit), missing: false };
  }
  if (!control.willValidate) return null;
  const { validity } = control;
  const type = control.type;
  if (type === "url" && control.value.trim() && !/^https?:\/\//i.test(control.value.trim()))
    return { message: "O link deve começar com http:// ou https://.", missing: true };
  if (validity.valid) return null;
  const wrong = (message: string): Found => ({ message, missing: true });
  if (validity.badInput) return wrong(type === "number" ? "Digite só números." : "Complete a data.");
  if (validity.valueMissing) {
    if (type === "date" || type === "month") return wrong("Informe a data.");
    if (type === "checkbox" || type === "radio") return wrong("Marque para continuar.");
    if (type === "file") return wrong("Escolha um arquivo.");
    return wrong(control instanceof HTMLSelectElement ? "Escolha uma opção." : "Preencha este campo.");
  }
  if (validity.typeMismatch) return wrong(type === "email" ? "Confira o e-mail." : "Confira o link.");
  if (validity.rangeUnderflow || validity.rangeOverflow) {
    const { min, max } = control as HTMLInputElement;
    if (type !== "number") return wrong("A data está fora do período permitido.");
    return wrong(min && max ? `Informe de ${min} a ${max}.` : min ? `No mínimo ${min}.` : `No máximo ${max}.`);
  }
  if (validity.stepMismatch) return wrong("Informe um número inteiro.");
  if (validity.tooShort) return wrong(`Pelo menos ${(control as HTMLInputElement).minLength} caracteres.`);
  if (validity.patternMismatch) return wrong(control.title || "Confira o formato.");
  return wrong(control.validationMessage);
}

let noteId = 0;

export function liveValidation(form: HTMLFormElement, rules: () => Validate | undefined) {
  const shown = new Map<HTMLElement, HTMLElement>();
  const touched = new WeakSet<HTMLElement>();
  let typing: ReturnType<typeof setTimeout> | undefined;
  const leaving = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

  function controlOf(issue: Issue): HTMLElement | null {
    if (issue.index !== undefined) {
      const name = CSS.escape(issue.field);
      const rows = form.querySelectorAll<HTMLElement>(
        `[name="${name}"]:not([type=hidden]), [data-field="${name}"] [data-issue-control]`,
      );
      if (rows[issue.index]) return rows[issue.index];
    }
    return findControl(form, issue.field)?.control ?? null;
  }

  /** Todos os erros de agora, um por campo; a regra do formulário fala melhor que a do HTML e a substitui. */
  function collect() {
    const all = new Map<HTMLElement, Found>();
    for (const control of form.elements) {
      if (!isControl(control)) continue;
      const own = ownIssue(control);
      if (own) all.set(control, own);
    }
    for (const issue of rules()?.(new FormData(form)) ?? []) {
      const control = controlOf(issue);
      if (!control) continue;
      const own = all.get(control);
      if (!own || own.missing) all.set(control, { message: issue.message, missing: issue.missing ?? false });
    }
    return all;
  }

  function show(control: HTMLElement, message: string) {
    const current = shown.get(control);
    if (current) {
      if (current.textContent !== message) current.textContent = message;
      return;
    }
    const note = document.createElement("p");
    note.id = `issue-${++noteId}`;
    note.setAttribute(NOTE, "");
    note.className = "m-0 text-xs font-medium text-destructive";
    note.textContent = message;
    control.setAttribute("aria-invalid", "true");
    control.setAttribute("aria-describedby", `${control.getAttribute("aria-describedby") ?? ""} ${note.id}`.trim());
    const row = control.closest<HTMLElement>("[data-issue-row]");
    const box = control.closest<HTMLElement>("[data-field]");
    if (row && form.contains(row)) {
      note.classList.add("col-span-full");
      row.append(note);
    } else if (box && form.contains(box)) {
      box.setAttribute("data-has-issue", "");
      box.append(note);
    } else {
      note.classList.add("mt-1");
      (control.closest<HTMLElement>('[data-slot="input-group"]') ?? control).insertAdjacentElement("afterend", note);
    }
    shown.set(control, note);
  }

  function hide(control: HTMLElement) {
    const note = shown.get(control);
    if (!note) return;
    shown.delete(control);
    const box = note.closest<HTMLElement>("[data-field]");
    note.remove();
    if (!box?.querySelector(`[${NOTE}]`)) box?.removeAttribute("data-has-issue");
    control.removeAttribute("aria-invalid");
    const rest = (control.getAttribute("aria-describedby") ?? "").split(/\s+/).filter((id) => id && id !== note.id);
    if (rest.length) control.setAttribute("aria-describedby", rest.join(" "));
    else control.removeAttribute("aria-describedby");
  }

  /** Atualiza os erros que já estão na tela (somem assim que corrigidos). */
  function refresh(all = collect()) {
    for (const control of [...shown.keys()]) {
      const found = form.contains(control) ? all.get(control) : undefined;
      if (found) show(control, found.message);
      else hide(control);
    }
    return all;
  }

  function onPause() {
    for (const [control, found] of refresh()) if (!found.missing) show(control, found.message);
  }

  function onLeft(control: HTMLElement) {
    leaving.delete(control);
    const all = refresh();
    const found = form.contains(control) ? all.get(control) : undefined;
    if (found) show(control, found.message);
  }

  /** Contador no rótulo (não empurra nada), só perto do limite; em vermelho quando passa. */
  function count(control: Control, focused: boolean) {
    const limit = limitOf(control);
    if (!limit || control.inputMode === "numeric") return;
    const label = control.labels?.[0];
    if (!label || label.classList.contains("sr-only")) return;
    let counter = label.querySelector<HTMLElement>(`[${COUNTER}]`);
    const length = sentLength(control.value);
    if (length <= limit && (!focused || limit - length > counterMargin(limit))) {
      counter?.remove();
      return;
    }
    if (!counter) {
      counter = document.createElement("span");
      counter.setAttribute(COUNTER, "");
      counter.setAttribute("aria-hidden", "true");
      label.append(counter);
    }
    counter.className = `ml-auto shrink-0 pl-2 num ${length > limit ? "font-semibold text-destructive" : "font-normal text-muted-foreground"}`;
    counter.textContent = `${length}/${limit}`;
  }

  const onInput = (event: Event) => {
    if (!isControl(event.target)) return;
    const control = event.target;
    touched.add(control);
    count(control, true);
    // depois do React: os campos controlados e os ocultos já estão com o valor novo
    if (shown.size) setTimeout(refresh);
    clearTimeout(typing);
    typing = setTimeout(onPause, TYPING_PAUSE);
  };
  const onFocusIn = (event: FocusEvent) => {
    if (!isControl(event.target)) return;
    clearTimeout(leaving.get(event.target));
    leaving.delete(event.target);
    count(event.target, true);
  };
  const onFocusOut = (event: FocusEvent) => {
    if (!isControl(event.target)) return;
    const control = event.target;
    count(control, false);
    if (!touched.has(control)) return;
    clearTimeout(leaving.get(control));
    leaving.set(
      control,
      setTimeout(() => onLeft(control), LEAVING_PAUSE),
    );
  };
  // seletores e listas guardam a escolha em campos ocultos, que mudam sem evento nenhum
  const observer = new MutationObserver(() => {
    if (shown.size) refresh();
  });

  form.addEventListener("input", onInput);
  form.addEventListener("change", onInput);
  form.addEventListener("focusin", onFocusIn);
  form.addEventListener("focusout", onFocusOut);
  observer.observe(form, { subtree: true, childList: true, attributes: true, attributeFilter: ["value"] });

  function stopTimers() {
    clearTimeout(typing);
    for (const timer of leaving.values()) clearTimeout(timer);
    leaving.clear();
  }
  function clear() {
    stopTimers();
    for (const control of [...shown.keys()]) hide(control);
    form.querySelectorAll(`[${COUNTER}]`).forEach((counter) => counter.remove());
  }

  return {
    clear,
    /** Confere tudo antes de enviar: mostra todos os erros e leva ao primeiro. Devolve se pode enviar. */
    check() {
      stopTimers();
      const all = refresh();
      for (const [control, found] of all) show(control, found.message);
      if (!all.size) return true;
      const [first] = [...all.keys()].sort((a, b) =>
        a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
      );
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
      return false;
    },
    destroy() {
      clear();
      observer.disconnect();
      form.removeEventListener("input", onInput);
      form.removeEventListener("change", onInput);
      form.removeEventListener("focusin", onFocusIn);
      form.removeEventListener("focusout", onFocusOut);
    },
  };
}

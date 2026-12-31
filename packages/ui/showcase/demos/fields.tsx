import { useActionState, useState } from "react";
import { IconSearch } from "@tabler/icons-react";
import { ActionForm } from "@geas/ui/components/action-form";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { ColorSwatches } from "@geas/ui/components/color-swatches";
import { DateInput, DateRangeInput } from "@geas/ui/components/date-input";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldTitle } from "@geas/ui/components/field";
import { FilePicker } from "@geas/ui/components/file-picker";
import { HelpHint } from "@geas/ui/components/help-hint";
import { Input } from "@geas/ui/components/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@geas/ui/components/input-group";
import { FormFooter } from "@geas/ui/components/form-footer";
import { Label } from "@geas/ui/components/label";
import { MonthInput, MonthRangeInput, MonthsToggle } from "@geas/ui/components/month-input";
import { MonthPicker } from "@geas/ui/components/month-picker";
import { MoneyInput } from "@geas/ui/components/money-input";
import { CreatableCombobox, OptionCombobox, OptionSelect } from "@geas/ui/components/option-controls";
import { RadioGroup, RadioGroupItem } from "@geas/ui/components/radio-group";
import { Textarea } from "@geas/ui/components/textarea";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { FILL_COLOR_HEX } from "@geas/ui/lib/fill-colors";
import type { Demo } from "../components";

const BRANCHES = [
  { value: "lobinho", label: "Lobinho" },
  { value: "escoteiro", label: "Escoteiro" },
  { value: "senior", label: "Sênior" },
];
const PEOPLE = [
  { value: "ana", label: "ANA EXEMPLO", detail: "Aninha" },
  { value: "caio", label: "CAIO EXEMPLO" },
  { value: "duda", label: "DUDA EXEMPLO", detail: "Dudu" },
];

function TextFields() {
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      <div className="grid gap-1.5">
        <Label htmlFor="v-nome">Nome</Label>
        <Input id="v-nome" placeholder="Ex.: Barraca para 4 pessoas" />
      </div>
      <div className="grid gap-1.5">
        <span className="flex items-center gap-1">
          <Label htmlFor="v-valor">Valor</Label>
          <HelpHint label="Como digitar o valor">Os dígitos entram pela direita: 3500 vira 35,00.</HelpHint>
        </span>
        <MoneyInput id="v-valor" defaultValue="35,00" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="v-data">Data</Label>
        <DateInput id="v-data" defaultValue="2027-02-28" aria-invalid aria-describedby="v-data-erro" />
        <FieldError id="v-data-erro">A data está fora do período permitido.</FieldError>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="v-grupo">Com ícone dentro</Label>
        <InputGroup>
          <InputGroupAddon>
            <IconSearch />
          </InputGroupAddon>
          <InputGroupInput id="v-grupo" placeholder="Buscar" />
        </InputGroup>
      </div>
      <div className="grid gap-1.5 sm:col-span-2">
        <Label htmlFor="v-obs">Observação</Label>
        <Textarea id="v-obs" rows={2} />
      </div>
    </div>
  );
}

function Dates() {
  const [range, setRange] = useState({ from: "2027-03-06", to: "2027-04-10" });
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      <div className="grid gap-1.5">
        <Label htmlFor="v-dia">Data</Label>
        <DateInput id="v-dia" name="day" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="v-limite">Só em março de 2027</Label>
        <DateInput id="v-limite" defaultValue="2027-03-13" min="2027-03-01" max="2027-03-31" required />
      </div>
      <div className="grid gap-1.5">
        <span className="text-xs/none font-medium">Período</span>
        <DateRangeInput value={range} onValueChange={setRange} />
        <p className="m-0 text-xs text-muted-foreground">
          De: {range.from || "vazio"} · Até: {range.to || "vazio"}
        </p>
      </div>
      <div className="grid gap-1.5">
        <span className="text-xs/none font-medium">Sem edição</span>
        <DateRangeInput defaultValue={{ from: "2027-03-06", to: "2027-04-10" }} disabled />
      </div>
    </div>
  );
}

function Months() {
  const [range, setRange] = useState({ from: "2027-03", to: "2027-05" });
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      <div className="grid gap-1.5">
        <Label htmlFor="v-mes">Mês</Label>
        <MonthInput id="v-mes" name="month" min="2026-11" max="2027-12" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="v-mes-vazio">Mês (pode ficar vazio)</Label>
        <MonthInput id="v-mes-vazio" defaultValue="2027-04" emptyLabel="Automático (março)" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="v-meses">De um mês a outro</Label>
        <MonthRangeInput id="v-meses" value={range} onValueChange={setRange} />
      </div>
      <div className="grid justify-items-start gap-1.5">
        <span className="text-xs/none font-medium">No cabeçalho (links)</span>
        <MonthPicker
          month="2027-03"
          href={(month) => `#mes-${month}`}
          period={{ from: "2027-03-01", to: "2027-03-31", onApply: () => {} }}
        />
      </div>
      <div className="grid gap-1.5 sm:col-span-2">
        <span id="v-acompanhados" className="text-xs/none font-medium">
          Meses acompanhados
        </span>
        <MonthsToggle aria-labelledby="v-acompanhados" name="months" defaultValue={["3", "4", "5"]} />
      </div>
    </div>
  );
}

function Choices() {
  const [branch, setBranch] = useState("lobinho");
  const [person, setPerson] = useState("");
  const [relative, setRelative] = useState({ value: "", text: "" });
  return (
    <div className="grid items-start gap-3 sm:grid-cols-2">
      <div className="grid gap-1.5">
        <Label htmlFor="v-ramo">Ramo</Label>
        <OptionSelect id="v-ramo" value={branch} onValueChange={setBranch} options={BRANCHES} emptyLabel="Todos" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="v-associado">Associado</Label>
        <OptionCombobox
          id="v-associado"
          value={person}
          onValueChange={setPerson}
          options={PEOPLE}
          placeholder="Buscar por nome ou apelido…"
        />
      </div>
      <div className="grid gap-1.5 sm:col-span-2">
        <Label htmlFor="v-familiar">Familiar (da lista ou nome novo)</Label>
        <CreatableCombobox id="v-familiar" {...relative} onChange={setRelative} options={PEOPLE} />
      </div>
    </div>
  );
}

function Checks() {
  const [control, setControl] = useState("lote");
  return (
    <div className="grid gap-3">
      <Label className="w-fit">
        <Checkbox defaultChecked /> Consumível
      </Label>
      <RadioGroup
        aria-label="Controle"
        value={control}
        onValueChange={(next) => setControl(next as string)}
        className="grid gap-2 sm:grid-cols-2"
      >
        {[
          { value: "lote", title: "Por quantidade", help: "Lotes com saldo, como pratos e cordas." },
          { value: "peca", title: "Por peça", help: "Cada item com etiqueta, como barracas." },
        ].map(({ value, title, help }) => (
          <FieldLabel key={value} htmlFor={`v-${value}`}>
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>{title}</FieldTitle>
                <FieldDescription>{help}</FieldDescription>
              </FieldContent>
              <RadioGroupItem value={value} id={`v-${value}`} />
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
    </div>
  );
}

function Colors() {
  const [color, setColor] = useState("areia");
  const [area, setArea] = useState("");
  return (
    <div className="grid gap-4 sm:flex sm:flex-wrap sm:gap-x-8">
      <ColorSwatches legend="Cor" value={color} onChange={setColor} />
      <ColorSwatches
        legend="Cor da área"
        value={area}
        onChange={setArea}
        automatic={{ label: "Do ramo", fill: FILL_COLOR_HEX.verde }}
      />
    </div>
  );
}

function FileField() {
  const [name, setName] = useState("");
  return (
    <div className="grid gap-1.5">
      <Label htmlFor="v-arquivo">Comprovante</Label>
      <FilePicker
        id="v-arquivo"
        text={name || "Escolher arquivo…"}
        onChange={(event) => setName(event.target.files?.[0]?.name ?? "")}
      />
    </div>
  );
}

function ServerForm() {
  const [result, action, pending] = useActionState(
    async (_previous: ActionResult, data: FormData): Promise<ActionResult> =>
      String(data.get("title") ?? "").trim().length < 3
        ? { error: "Use pelo menos 3 letras.", field: "title" }
        : { success: "Salvo." },
    {},
  );
  return (
    <ActionForm action={action} result={result} className="grid gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor="v-titulo">Título (salve vazio para ver o erro no campo)</Label>
        <Input id="v-titulo" name="title" />
      </div>
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          Salvar
        </Button>
        {result.success && (
          <span role="status" className="text-xs text-success">
            {result.success}
          </span>
        )}
      </div>
    </ActionForm>
  );
}

const Footer = () => (
  <FormFooter
    start={
      <Button variant="destructive" size="lg">
        Excluir material…
      </Button>
    }
  >
    <Button variant="outline" size="lg">
      Cancelar
    </Button>
    <Button size="lg">Salvar material</Button>
  </FormFooter>
);

export const FIELDS: Demo[] = [
  {
    title: "Texto e valor",
    of: ["input", "label", "field", "money-input", "input-group", "textarea", "help-hint"],
    Example: TextFields,
  },
  { title: "Data e período", of: ["date-input", "calendar"], Example: Dates },
  { title: "Mês", of: ["month-input", "month-picker"], Example: Months },
  { title: "Escolher da lista", of: ["option-controls", "select", "combobox"], Example: Choices },
  { title: "Marcar", of: ["checkbox", "radio-group"], Example: Checks },
  { title: "Cor", of: ["color-swatches"], Example: Colors },
  { title: "Arquivo", of: ["file-picker"], Example: FileField },
  { title: "Formulário", of: ["action-form"], Example: ServerForm },
  { title: "Pé do formulário", of: ["form-footer"], Example: Footer },
];

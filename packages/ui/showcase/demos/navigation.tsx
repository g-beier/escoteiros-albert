import { useState } from "react";
import { AppHeader, PageHeader, SectionTabs, UserMenu } from "@geas/ui";
import { AppMenu } from "@geas/ui/components/app-menu";
import { Button } from "@geas/ui/components/button";
import { StepTrack } from "@geas/ui/components/step-track";
import { WizardFooter, WizardPanel, WizardSteps } from "@geas/ui/components/wizard";
import { FILL_COLOR_HEX } from "@geas/ui/lib/fill-colors";
import type { Demo } from "../components";

const TABS = [
  { href: "/jovens", label: "Jovens", active: true },
  { href: "/adultos", label: "Adultos", active: false },
];

const MODULES = [
  {
    app: "associados",
    label: "Associados",
    areas: [
      { href: "/associados", label: "Associados", active: true, subs: [] },
      { href: "/associados/frequencia", label: "Frequência", active: false, subs: TABS },
    ],
    settings: { href: "/configuracoes", label: "Configurações", active: false },
  },
  {
    app: "inventario",
    label: "Inventário",
    areas: [{ href: "/materiais", label: "Materiais", active: false, subs: [] }],
  },
];

const Header = () => (
  // o "Pular para o conteúdo" fica escondido acima da página; aqui cairia sobre o título do exemplo
  <div className="grid grid-cols-[minmax(0,1fr)] gap-6 [&_.geas-skip-link]:hidden">
    <AppHeader
      title="Associados"
      menu={
        <AppMenu modules={MODULES} current="associados" common={[{ href: "/espacos", label: "Reserva de espaços" }]} />
      }
      navigation={[
        { href: "/associados", label: "Associados", active: true },
        { href: "/associados/frequencia", label: "Frequência", active: false },
      ]}
      settings={{ href: "/configuracoes", label: "Configurações", active: false }}
      quick={{ href: "/rapido", label: "Registro rápido", active: false }}
      account={
        <UserMenu
          email="ana.exemplo@example.org"
          logoutAction={async () => {}}
          helpLinks={[{ href: "/ajuda", label: "Ajuda" }]}
          adminLinks={[{ href: "/usuarios", label: "Usuários" }]}
        />
      }
    />
    <PageHeader
      title="Controle de dados"
      crumbs={[{ label: "Associados", href: "/associados" }, { label: "Controle de dados" }]}
      tabs={<SectionTabs label="Público" tabs={TABS} />}
      actions={
        <>
          <Button variant="outline">Relatórios</Button>
          <Button>Novo associado</Button>
        </>
      }
      description="Cabeçalho de página: caminho, título com abas, ações à direita e descrição."
    />
  </div>
);

const STEPS = [
  { id: "data", label: "Data e motivo" },
  { id: "financeiro", label: "Financeiro" },
  { id: "confirmar", label: "Confirmar" },
];
function Wizard() {
  const [step, setStep] = useState(1);
  const current = STEPS[step]!;
  return (
    <div className="grid gap-4">
      <WizardSteps steps={STEPS} current={current.id} />
      <WizardPanel key={current.id} title={current.label} description="Um passo por vez; os anteriores ficam com ✓.">
        <WizardFooter
          back={
            <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>
              Voltar
            </Button>
          }
        >
          <Button disabled={step === STEPS.length - 1} onClick={() => setStep(step + 1)}>
            Continuar
          </Button>
        </WizardFooter>
      </WizardPanel>
    </div>
  );
}

const TRACK = [
  { value: "0", name: "Início", label: "início" },
  { value: "1", name: "curso Preliminar", label: "curso", detail: "PRE" },
  { value: "2", name: "nível Preliminar", label: "nível", detail: "PRE", major: true },
  { value: "3", name: "curso Intermediário", label: "curso", detail: "INT" },
  { value: "4", name: "nível Intermediário", label: "nível", detail: "INT", major: true },
];
function Track() {
  const [value, setValue] = useState("2");
  return (
    <StepTrack
      aria-label="Situação formativa"
      fill={FILL_COLOR_HEX.verde}
      value={value}
      onValueChange={setValue}
      steps={TRACK.map((step) => ({ ...step, done: Number(step.value) <= Number(value) }))}
    />
  );
}

export const NAVIGATION: Demo[] = [
  {
    title: "Cabeçalho do app e da página",
    of: ["shell", "app-menu", "user-menu", "header-panel", "section-tabs-menu"],
    wide: true,
    Example: Header,
  },
  { title: "Assistente em passos", of: ["wizard"], Example: Wizard },
  { title: "Trilha de etapas", of: ["step-track"], Example: Track },
];

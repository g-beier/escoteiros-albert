import { SectionTabs } from "@geas/ui";

export function UsersTabs({ current }: { current: "pessoas" | "modelos" }) {
  return (
    <SectionTabs
      label="Usuários"
      tabs={[
        { href: "/usuarios", label: "Pessoas", active: current === "pessoas" },
        { href: "/usuarios/modelos", label: "Modelos", active: current === "modelos" },
      ]}
    />
  );
}

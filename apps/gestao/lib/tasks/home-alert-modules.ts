export const HOME_ALERT_MODULES = ["associados", "financeiro", "inventario", "educativos"] as const;
export type HomeAlertModule = (typeof HOME_ALERT_MODULES)[number];

export const HOME_ALERT_MODULE_LABELS: Record<HomeAlertModule | "acoes", string> = {
  associados: "Associados",
  acoes: "Ações",
  financeiro: "Financeiro",
  inventario: "Inventário",
  educativos: "Estrelas de atividade e transições",
};

export function isHomeAlertModule(value: string): value is HomeAlertModule {
  return HOME_ALERT_MODULES.some((module) => module === value);
}

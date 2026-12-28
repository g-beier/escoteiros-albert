import type { Permission } from "@/lib/permissions";

/** Quem vê a tela, pelo que pode (`Member.can`). Puro; as mesmas regras valem no banco (docs/permissoes.md). */
export type InventoryViewer = { can: (permission: Permission) => boolean };

/** O que a pessoa pode mudar nas telas de materiais (a ficha da lista leva isto ao cliente). */
export type StockPermissions = {
  /** Entradas, retiradas, transferências, condição e contagem. */
  move: boolean;
  /** Cadastrar e mudar o material, família e consumível, e converter para peças. */
  edit: boolean;
  /** O que registra já entra revisado; revisa o dos outros. */
  review: boolean;
  /** Ordem dos materiais e das variações, juntar materiais. */
  configure: boolean;
  /** Pôr à venda na Lojinha e mudar o preço. */
  sell: boolean;
};

export const stockPermissions = ({ can }: InventoryViewer): StockPermissions => ({
  move: can("inventario:movimentar"),
  edit: can("inventario:editar-materiais"),
  review: can("inventario:revisar-movimentacoes"),
  configure: can("inventario:configurar"),
  sell: can("lojinha:definir-precos"),
});

/** Lojinha do material: ordem das variações (quem configura) e venda (quem define preços). */
export const canOpenVariants = ({ configure, sell }: StockPermissions) => configure || sell;

export type SettingsTab = "divisoes" | "familias" | "historico";

export const SETTINGS_LABELS: Record<SettingsTab, string> = {
  divisoes: "Divisões",
  familias: "Famílias",
  historico: "Histórico",
};

/** Abas das Configurações que a pessoa abre; vazio = sem a engrenagem. */
export function permittedSettings({ can }: InventoryViewer): SettingsTab[] {
  return [
    can("inventario:configurar") && "divisoes",
    can("inventario:configurar") && "familias",
    canReadInventoryHistory({ can }) && "historico",
  ].filter((tab): tab is SettingsTab => !!tab);
}

/** Histórico do módulo (`can_read_audit`). */
export const canReadInventoryHistory = ({ can }: InventoryViewer) => can("historico:ver") && can("inventario:ver");

/** Corrigir ou recusar uma movimentação por revisar mexe no estoque (`inventory_correct_movement`, `inventory_undo_review`). */
export const canAnswerMovement = ({ can }: InventoryViewer) =>
  can("inventario:revisar-movimentacoes") && can("inventario:movimentar");

/** Planilhas do Inventário (`can_import_inventory`): trocam o inventário inteiro, já revisado e com os preços. */
export const canImportInventory = ({ can }: InventoryViewer) =>
  can("inventario:editar-materiais") &&
  can("inventario:revisar-movimentacoes") &&
  can("inventario:configurar") &&
  can("lojinha:definir-precos");

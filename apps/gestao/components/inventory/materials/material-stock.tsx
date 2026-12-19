"use client";

import type { Option } from "@geas/ui/components/option-controls";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { ActionSuccessContext } from "@/components/shell/action-dialog";
import type { Lot, Material, Unit } from "@/lib/inventory/model";
import { AddLotButton, LotsTable } from "./lots-table";
import { AddUnitButton, UnitsTable } from "./units-table";
import { VariantsButton } from "./variants-dialog";

/**
 * Lotes ou peças do material, na página do material e na ficha da lista. `onChanged` roda depois de cada gravação de
 * um diálogo daqui (não ao cancelar): a ficha recarrega os dados que buscou no cliente. `filtered` = só uma divisão.
 */
export function MaterialStock({
  material,
  lots,
  units,
  locations,
  nextTag,
  canWrite,
  canReview,
  locationId,
  filtered = false,
  onChanged,
}: {
  material: Material;
  lots: (Lot & { path: string })[];
  units: (Unit & { path: string })[];
  locations: Option[];
  nextTag: string | null;
  canWrite: boolean;
  canReview: boolean;
  locationId?: string;
  filtered?: boolean;
  onChanged?: () => void;
}) {
  const isLot = material.tracking === "lot";
  const count = isLot ? lots.length : units.filter((unit) => !unit.written_off_at).length;
  const countLabel = isLot ? (count === 1 ? "lote" : "lotes") : count === 1 ? "peça" : "peças";
  return (
    <ActionSuccessContext.Provider value={onChanged ?? null}>
      <SectionCard>
        <SectionHeader title={isLot ? "Lotes" : "Peças"}>
          <SectionCount>
            {count} {countLabel}
            {filtered && " nesta divisão"}
          </SectionCount>
          {/* Lojinha: ordem das variações e preço por variação (Editor) */}
          {isLot && canReview && material.active && lots.length > 0 && (
            <VariantsButton materialId={material.id} materialName={material.name} />
          )}
          {canWrite &&
            material.active &&
            (isLot ? (
              <AddLotButton
                materialId={material.id}
                locations={locations}
                canSell={canReview}
                locationId={locationId}
              />
            ) : (
              <AddUnitButton
                materialId={material.id}
                locations={locations}
                nextTag={nextTag}
                familyCode={material.family_code}
                locationId={locationId}
              />
            ))}
        </SectionHeader>
        {isLot ? (
          <LotsTable
            materialId={material.id}
            materialName={material.name}
            consumable={material.consumable}
            lots={lots}
            locations={locations}
            canEdit={canWrite}
            canSell={canReview}
            showLocation={!filtered}
          />
        ) : (
          <UnitsTable
            materialId={material.id}
            units={units}
            locations={locations}
            canEdit={canWrite}
            nextTag={nextTag}
            familyCode={material.family_code}
            showLocation={!filtered}
          />
        )}
      </SectionCard>
    </ActionSuccessContext.Provider>
  );
}

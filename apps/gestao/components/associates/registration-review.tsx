"use client";

import { useState } from "react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { resolveRegistrationReview } from "@/app/(associados)/associados/controle/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { dateBR } from "@/lib/format";
import type { RegistrationReview as Review } from "@/lib/server/associates/registration-reviews";

const actions = { accept: "Aceitar", correct: "Corrigir", undo: "Desfazer" } as const;

export function RegistrationReview({
  review,
  canReview,
  canReadEntry,
}: {
  review: Review;
  canReview: boolean;
  canReadEntry: boolean;
}) {
  const [decision, setDecision] = useState<keyof typeof actions | null>(null);
  return (
    <SectionCard aria-labelledby="registration-review-title">
      <SectionHeader titleId="registration-review-title" title="Renovação para revisar" />
      <div className="grid gap-3 p-4 text-sm">
        <p className="num">
          Validade de {review.beforeValidity ? dateBR(review.beforeValidity) : "—"} para {dateBR(review.validity)}.
          Ano-base de {review.beforeYear ?? "—"} para {review.year}.
        </p>
        {canReadEntry && review.entryId && (
          <Link href={`/financeiro/lancamentos/${review.entryId}`}>Ver lançamento da renovação</Link>
        )}
        {canReview && (
          <div className="flex flex-wrap gap-2">
            {(Object.keys(actions) as (keyof typeof actions)[]).map((key) => (
              <Button
                key={key}
                size="sm"
                variant={key === "accept" ? "default" : "outline"}
                onClick={() => setDecision(key)}
              >
                {actions[key]}
              </Button>
            ))}
          </div>
        )}
      </div>
      {decision && (
        <ActionDialog
          open
          onOpenChange={(open) => {
            if (!open) setDecision(null);
          }}
          title={`${actions[decision]} a atualização da ficha`}
          description={
            decision === "undo"
              ? "A validade e o ano-base voltam aos valores anteriores. O lançamento financeiro permanece vinculado."
              : undefined
          }
          action={resolveRegistrationReview}
          submitLabel={actions[decision]}
          hidden={{ reviewId: review.id, decision }}
        >
          {decision === "correct" && (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor="renewal-validity">Validade</Label>
                <Input id="renewal-validity" name="validity" type="date" defaultValue={review.validity} required />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="renewal-year">Ano-base</Label>
                <Input
                  id="renewal-year"
                  name="year"
                  type="number"
                  min={1900}
                  max={2100}
                  defaultValue={review.year}
                  required
                />
              </div>
            </>
          )}
          {decision === "undo" && (
            <div className="grid gap-1.5">
              <Label htmlFor="renewal-reason">Motivo</Label>
              <Input id="renewal-reason" name="reason" maxLength={200} required />
            </div>
          )}
        </ActionDialog>
      )}
    </SectionCard>
  );
}

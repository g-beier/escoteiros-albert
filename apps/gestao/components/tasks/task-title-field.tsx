"use client";

import type { ComponentProps } from "react";
import { Textarea } from "@geas/ui/components/textarea";
import { cn } from "@geas/ui/lib/utils";
import { TASK_TITLE_MAX } from "@/lib/tasks/model";

/** Descrição de uma ação: cresce com o texto, mas é uma frase só, então Enter salva como nos outros campos. */
export function TaskTitleField({ className, ...props }: ComponentProps<typeof Textarea>) {
  return (
    <Textarea
      rows={1}
      maxLength={TASK_TITLE_MAX}
      required
      className={cn("min-h-0 py-1", className)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || event.nativeEvent.isComposing || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        event.currentTarget.form?.requestSubmit();
      }}
      {...props}
    />
  );
}

"use client";

import { useState } from "react";
import { IconPlus } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { TaskDialog, type TaskFormContext } from "@/components/tasks/task-dialog";
import type { TaskKind } from "@/lib/tasks/model";

/** "Nova ação": abre o cadastro curto. */
export function NewTaskButton({
  context,
  defaultKind,
  label = "Nova ação",
  variant = "default",
}: {
  context: TaskFormContext;
  defaultKind?: TaskKind;
  label?: string;
  variant?: "default" | "outline";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        <IconPlus aria-hidden /> {label}
      </Button>
      {open && <TaskDialog open onOpenChange={setOpen} context={context} defaultKind={defaultKind} />}
    </>
  );
}

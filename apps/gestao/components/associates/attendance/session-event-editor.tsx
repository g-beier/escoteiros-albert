"use client";

import dynamic from "next/dynamic";
import { useState, useTransition } from "react";
import { IconPencil } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@geas/ui/components/button";
import { loadSessionEventEditor } from "@/app/(associados)/associados/frequencia/actions";

const EventDialog = dynamic(() => import("@/components/tasks/event-dialog").then((module) => module.EventDialog));

export function SessionEventEditor({ sessionId }: { sessionId: string }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadSessionEventEditor>>["data"]>();
  const [pending, startTransition] = useTransition();

  function edit() {
    startTransition(async () => {
      try {
        const result = await loadSessionEventEditor(sessionId);
        if (result.error) toast.error(result.error);
        else setData(result.data);
      } catch {
        toast.error("Não foi possível abrir o evento. Confira a conexão e tente de novo.");
      }
    });
  }

  return (
    <>
      <Button variant="outline" onClick={edit} disabled={pending}>
        <IconPencil data-icon="inline-start" aria-hidden /> {pending ? "Abrindo…" : "Editar evento…"}
      </Button>
      {data && (
        <EventDialog
          open
          onOpenChange={(open) => {
            if (!open) setData(undefined);
          }}
          event={data.event}
          task={data.task}
          context={data.context}
          organizers={data.context.organizers}
        />
      )}
    </>
  );
}

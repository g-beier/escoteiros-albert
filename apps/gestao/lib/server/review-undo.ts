import type { Db } from "@/lib/server/db";
import { run } from "@/lib/server/pg/db";

export type ReviewArea = "finance" | "associate" | "taskCheck" | "task" | "taskEvent";

const functions: Record<ReviewArea, string> = {
  finance: "ledger_entry_undo_review",
  associate: "associate_undo_review",
  taskCheck: "task_check_undo_review",
  task: "task_edit_undo_review",
  taskEvent: "task_edit_undo_review",
};

export async function undoReview(db: Db, area: ReviewArea, id: string, reason: string) {
  await run(db, (sql) => {
    const eventArgument = area === "task" || area === "taskEvent" ? sql`${area === "taskEvent"},` : sql``;
    return sql`select ${sql("public." + functions[area])}(${id}::uuid, ${eventArgument} ${reason})`;
  });
}

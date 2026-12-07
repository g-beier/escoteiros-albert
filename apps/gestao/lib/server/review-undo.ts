import type { Db } from "@/lib/server/db";
import { run } from "@/lib/server/pg/db";

export type ReviewArea = "finance" | "associate" | "inventory" | "taskCheck" | "task" | "taskEvent";

const functions: Record<ReviewArea, string> = {
  finance: "ledger_entry_undo_review",
  associate: "associate_undo_review",
  inventory: "inventory_undo_review",
  taskCheck: "task_check_undo_review",
  task: "task_edit_undo_review",
  taskEvent: "task_edit_undo_review",
};

export async function undoReview(db: Db, area: ReviewArea, id: string, reason: string) {
  await run(db, (sql) => {
    const argument = area === "inventory" ? sql`${id}::bigint` : sql`${id}::uuid`;
    const eventArgument = area === "task" || area === "taskEvent" ? sql`${area === "taskEvent"},` : sql``;
    return sql`select ${sql("public." + functions[area])}(${argument}, ${eventArgument} ${reason})`;
  });
}

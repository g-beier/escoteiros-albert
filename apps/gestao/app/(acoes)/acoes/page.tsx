import { redirect } from "next/navigation";

/** A raiz do módulo é a página do mês. */
export default function TasksHome() {
  redirect("/acoes/mes");
}

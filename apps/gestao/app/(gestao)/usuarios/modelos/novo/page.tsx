import { notFound } from "next/navigation";
import { pageSession } from "@/lib/server/session";
import { PresetPage } from "../preset-page";

export const metadata = { title: "Novo modelo" };

export default async function NewPresetPage() {
  const { member } = await pageSession();
  if (!member?.can("usuarios:gerenciar")) notFound();
  return <PresetPage member={member} />;
}

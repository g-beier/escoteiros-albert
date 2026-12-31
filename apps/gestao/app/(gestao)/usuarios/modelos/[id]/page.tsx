import { notFound } from "next/navigation";
import { listPresets } from "@/lib/server/users";
import { pageSession } from "@/lib/server/session";
import { PresetPage } from "../preset-page";

export const metadata = { title: "Modelo de permissão" };

export default async function EditPresetPage({ params }: { params: Promise<{ id: string }> }) {
  const { member } = await pageSession();
  if (!member?.can("usuarios:gerenciar")) notFound();
  const { id } = await params;
  const preset = (await listPresets(member.db, member.groupId)).find((entry) => entry.id === id);
  if (!preset) notFound();
  return <PresetPage member={member} preset={preset} />;
}

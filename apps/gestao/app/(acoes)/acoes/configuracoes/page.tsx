import { redirect } from "next/navigation";
import { TASKS_SETTINGS_HOME } from "@/components/tasks/app-header";

export default function SettingsPage() {
  redirect(TASKS_SETTINGS_HOME);
}

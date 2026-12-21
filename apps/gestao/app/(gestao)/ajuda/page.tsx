import type { Metadata } from "next";
import { HelpIndex } from "@/components/wiki/help-index";

export const metadata: Metadata = { title: "Ajuda · GEAS Gestão" };

export default function HelpPage() {
  return <HelpIndex />;
}

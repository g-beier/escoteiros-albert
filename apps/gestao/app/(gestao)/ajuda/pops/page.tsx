import type { Metadata } from "next";
import { HelpIndex } from "@/components/wiki/help-index";

export const metadata: Metadata = { title: "Procedimentos (POPs)" };

export default function ProceduresPage() {
  return <HelpIndex proceduresOnly />;
}

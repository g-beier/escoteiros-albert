import type { Metadata } from "next";
import { baseMetadata, baseViewport, moduleTitle, RootHtml } from "@/components/shell/root-layout";
import "../globals.css";

export const viewport = baseViewport;

export const metadata: Metadata = {
  ...baseMetadata,
  title: moduleTitle("Financeiro"),
  description: "Gestão financeira do grupo escoteiro",
};

export default function FinanceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <RootHtml module="financeiro">{children}</RootHtml>;
}

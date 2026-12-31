import type { Metadata } from "next";
import { baseMetadata, baseViewport, moduleTitle, RootHtml } from "@/components/shell/root-layout";
import "../globals.css";

export const viewport = baseViewport;

export const metadata: Metadata = {
  ...baseMetadata,
  title: moduleTitle("Ações"),
  description: "Programa de Grupo: ações, eventos e acompanhamento",
};

export default function TasksLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <RootHtml module="acoes">{children}</RootHtml>;
}

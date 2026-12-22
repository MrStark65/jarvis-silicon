import type { Metadata } from "next";
import ComponentBuilder from "./ComponentBuilder";

export const metadata: Metadata = { title: "AI Components | Jarvis Silicon" };

export default function ComponentsPage() {
  return <ComponentBuilder />;
}

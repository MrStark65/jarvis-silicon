import type { Metadata } from "next";
import WorkspaceSession from "@/components/WorkspaceSession";

export const metadata: Metadata = { title: "3D Model Studio | Jarvis Silicon" };

export default function ModelStudioPage() {
  return <WorkspaceSession studio />;
}

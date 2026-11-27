import type { Metadata } from "next";
import { CrewStories } from "@/components/crew/crew-stories";
import "./crew.css";

export const metadata: Metadata = { title: "Crew & Stories", description: "Historias de CREMA y alertas para los próximos drops." };

export default function CrewPage() {
  return <CrewStories />;
}

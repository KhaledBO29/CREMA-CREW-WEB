import type { Metadata } from "next";
import { OutfitStudio } from "@/components/outfits/outfit-studio";
import "../probador.css";
import "./outfits.css";

export const metadata: Metadata = { title: "Armar conjunto" };

export default function OutfitPage() {
  return <OutfitStudio generativeAvailable={false} />;
}

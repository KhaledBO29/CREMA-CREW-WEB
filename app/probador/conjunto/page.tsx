import type { Metadata } from "next";
import { OutfitStudio } from "@/components/outfits/outfit-studio";
import { isHuggingFaceToken } from "@/lib/tryon/generative";
import "../probador.css";
import "./outfits.css";

export const metadata: Metadata = { title: "Armar conjunto" };

export default function OutfitPage() {
  return <OutfitStudio generativeAvailable={Boolean(process.env.TRYON_SESSION_SECRET && isHuggingFaceToken(process.env.HF_TOKEN?.trim()))} />;
}

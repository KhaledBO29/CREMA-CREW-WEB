import type { Metadata } from "next";
import { connection } from "next/server";
import { TryOnStudio } from "@/components/try-on-studio";
import { isHuggingFaceToken } from "@/lib/tryon/generative";
import "../probador.css";

export const metadata: Metadata = { title: "Armar conjunto" };

export default async function OutfitPage() {
  await connection();
  return <TryOnStudio outfit
    generativeAvailable={Boolean(process.env.TRYON_SESSION_SECRET && isHuggingFaceToken(process.env.HF_TOKEN?.trim()))}
  />;
}

import type { Metadata } from "next";
import { TryOnStudio } from "@/components/try-on-studio";
import { isHuggingFaceToken } from "@/lib/tryon/generative";
import "./probador.css";
import "./conjunto/outfits.css";

export const metadata: Metadata = { title: "Probador Virtual" };

export default async function TryOnPage({ searchParams }: { searchParams: Promise<{ prenda?: string | string[] }> }) {
  const { prenda } = await searchParams;
  return <TryOnStudio
    initialProduct={typeof prenda === "string" ? prenda : undefined}
    generativeAvailable={Boolean(process.env.TRYON_SESSION_SECRET && isHuggingFaceToken(process.env.HF_TOKEN?.trim()))}
  />;
}

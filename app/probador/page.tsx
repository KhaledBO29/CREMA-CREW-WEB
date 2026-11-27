import type { Metadata } from "next";
import { TryOnStudio } from "@/components/try-on-studio";
import "./probador.css";

export const metadata: Metadata = { title: "Probador Virtual" };

export default async function TryOnPage({ searchParams }: { searchParams: Promise<{ prenda?: string | string[] }> }) {
  const { prenda } = await searchParams;
  return <TryOnStudio
    initialProduct={typeof prenda === "string" ? prenda : undefined}
    generativeAvailable={process.env.HF_TOKEN?.trim().startsWith("hf_") ?? false}
  />;
}

import type { Metadata } from "next";
import { OutfitInventory } from "@/components/outfits/outfit-inventory";
import "../probador/conjunto/outfits.css";

export const metadata: Metadata = { title: "Mis conjuntos" };

export default function InventoryPage() {
  return <OutfitInventory />;
}

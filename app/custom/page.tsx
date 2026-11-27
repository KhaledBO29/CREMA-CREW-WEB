import type { Metadata } from "next";
import { CustomQuote } from "@/components/custom-quote";
import "../operations.css";

export const metadata: Metadata = { title: "Custom & Dotaciones" };

export default function CustomPage() {
  return <CustomQuote whatsappNumber={process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? ""} />;
}

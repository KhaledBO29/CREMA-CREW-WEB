import type { Metadata } from "next";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import "./beta.css";
import { BetaShell } from "@/components/beta-shell";

export const metadata: Metadata = {
  title: { default: "CREMA ® | Streetwear colombiano", template: "%s | CREMA ®" },
  description: "Drops limitados, prendas custom y probador virtual de CREMA ®, streetwear colombiano desde 2018.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className="dark">
      <body><BetaShell>{children}</BetaShell></body>
    </html>
  );
}

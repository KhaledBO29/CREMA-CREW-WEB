import type { Metadata } from "next";
import { DemoAdmin } from "@/components/demo-admin";
import "../operations.css";

export const metadata: Metadata = { title: "Demo Admin", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <DemoAdmin />;
}

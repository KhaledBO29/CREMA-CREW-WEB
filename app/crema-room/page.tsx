import type { Metadata } from "next";
import { CremaRoom } from "@/components/room/crema-room";
import "./room.css";

export const metadata: Metadata = { title: "CREMA ROOM", description: "Tu avatar, tu habitación y tu colección CREMA." };

export default async function CremaRoomPage({ searchParams }: { searchParams: Promise<{ pieza?: string | string[] }> }) {
  const { pieza } = await searchParams;
  return <CremaRoom key={typeof pieza === "string" ? pieza : ""} initialItem={typeof pieza === "string" ? pieza : undefined} />;
}

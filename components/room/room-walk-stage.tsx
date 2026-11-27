"use client";

import { ArrowLeft, ArrowRight, Laptop, Shirt } from "lucide-react";
import Image from "next/image";
import { productsById, type Product } from "@/data/mockCatalog";
import type { Avatar, RoomSlot, RoomStyle } from "@/store/useCrewRoom";
import { RoomAvatar, RoomScene } from "./room-art";
import { useRoomWalk, type RoomStation } from "./use-room-walk";

export function RoomWalkStage({ room, avatar, unlocked, equipped, blocked, onOpenStation, onEquip }: {
  room: RoomStyle;
  avatar: Avatar;
  unlocked: Product[];
  equipped: Partial<Record<RoomSlot, string>>;
  blocked: boolean;
  onOpenStation: (station: RoomStation) => void;
  onEquip: (product: Product) => void;
}) {
  const walk = useRoomWalk(blocked, onOpenStation);
  return <>
    <div className="room-scene" data-room={room} tabIndex={0} role="region" aria-label="Recorrido lateral por el cuarto">
      <RoomScene room={room} />
      <div className="room-rack" aria-label="Perchero de prendas desbloqueadas">
        {unlocked.slice(0, 6).map((product) => <button key={product.id} type="button" title={product.name} aria-label={`Equipar ${product.name}`}
          aria-pressed={equipped[product.roomAsset2D.slot] === product.id} onClick={() => onEquip(product)}>
          <Image src={product.roomAsset2D.src} alt="" fill sizes="(max-width: 730px) 12vw, 85px" unoptimized />
        </button>)}
        {!unlocked.length && <span>Tu perchero está vacío</span>}
      </div>
      <div className="room-walker" style={{ left: `${walk.x}%` }}>
        <RoomAvatar avatar={avatar} body={productsById[equipped.body ?? ""]} head={productsById[equipped.head ?? ""]} legs={productsById[equipped.legs ?? ""]} />
      </div>
      <button type="button" className="room-station room-station-pc" data-near={walk.near === "pc"} onClick={() => walk.enter("pc")}>
        <Laptop size={15} aria-hidden="true" /> PC
      </button>
      <button type="button" className="room-station room-station-closet" data-near={walk.near === "closet"} onClick={() => walk.enter("closet")}>
        <Shirt size={15} aria-hidden="true" /> Armario CREMA
      </button>
    </div>
    <div className="room-walk-controls">
      <div role="group" aria-label="Mover avatar">
        <button type="button" className="icon-button" aria-label="Mover a la izquierda" aria-keyshortcuts="ArrowLeft" onClick={() => walk.nudge(-1)}><ArrowLeft size={19} /></button>
        <button type="button" className="icon-button" aria-label="Mover a la derecha" aria-keyshortcuts="ArrowRight" onClick={() => walk.nudge(1)}><ArrowRight size={19} /></button>
      </div>
      <p aria-live="polite">{walk.near === "pc" ? "PC · Pulsa E para pedir la colección" : walk.near === "closet" ? "Armario · Pulsa E para entrar" : "Camina hacia el PC o el armario con ← →"}</p>
      <button type="button" className="button button-primary room-use" aria-keyshortcuts="E" disabled={!walk.near} onClick={walk.interact}>
        <kbd>E</kbd> Interactuar
      </button>
    </div>
  </>;
}

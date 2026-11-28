"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Bell, Check, Laptop, Shirt, X } from "lucide-react";
import { nextDrop } from "@/data/crew";
import type { Product } from "@/data/mockCatalog";
import { useCrewRoom, type RoomSlot } from "@/store/useCrewRoom";
import { Modal } from "@/components/modal";
import type { RoomStation } from "./use-room-walk";

export function RoomStations({ station, onClose, unlocked, equipped, simulated, onEquip }: {
  station: RoomStation | null;
  onClose: () => void;
  unlocked: Product[];
  equipped: Partial<Record<RoomSlot, string>>;
  simulated: boolean;
  onEquip: (product: Product) => void;
}) {
  const followsDrop = useCrewRoom((state) => state.followsDrop);
  const followDrop = useCrewRoom((state) => state.followDrop);
  return <Modal open={station !== null} onClose={onClose} className="room-station-dialog" titleId="room-station-title">
    {station && <div className="room-station-content">
      <header>
        <h2 id="room-station-title">{station === "pc" ? <><Laptop size={23} /> PC de la Crew</> : <><Shirt size={23} /> Armario CREMA</>}</h2>
        <button type="button" className="icon-button" aria-label="Cerrar y volver al cuarto" onClick={onClose} autoFocus><X size={21} /></button>
      </header>
      {station === "pc" ? <div className="room-pc-drop">
        <p className="eyebrow">Próxima colección · Demo</p>
        <h3>{nextDrop.name}</h3>
        <p>Pide la próxima colección para recibir un aviso en la campana de la tienda cuando esté disponible.</p>
        <div className="room-actions">
          <button type="button" className="button button-primary" disabled={followsDrop} onClick={followDrop}>
            {followsDrop ? <Check size={16} /> : <Bell size={16} />}{followsDrop ? "Solicitud registrada" : "Pedir nueva colección"}
          </button>
          <Link href="/crew#proximo-drop" className="button button-muted" onClick={onClose}>Ver próximo drop <ArrowUpRight size={16} /></Link>
        </div>
      </div> : <>
        <p>{simulated ? "Armario de demostración." : "Aquí aparecen las prendas desbloqueadas con tus compras de la beta."}</p>
        {unlocked.length ? <div className="room-wardrobe">
          {unlocked.map((product) => {
            const isEquipped = equipped[product.roomAsset2D.slot] === product.id;
            return <button key={product.id} type="button" className="room-wardrobe-item" aria-pressed={isEquipped}
              onClick={() => { onEquip(product); onClose(); }}>
              <span className="room-wardrobe-art"><Image src={product.roomAsset2D.src} alt="" fill sizes="140px" unoptimized /></span>
              <strong>{product.name}</strong><small>{isEquipped ? "Equipada" : "Vestir en el avatar"}</small>
            </button>;
          })}
        </div> : <Link href="/#tienda" className="button button-primary" onClick={onClose}>Explorar prendas en la tienda <ArrowUpRight size={16} /></Link>}
      </>}
    </div>}
  </Modal>;
}

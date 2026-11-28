"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bell, X } from "lucide-react";
import { mockCatalog } from "@/data/mockCatalog";
import { useCrewRoom } from "@/store/useCrewRoom";
import { availableStock, stockStatus, useStore } from "@/store/useStore";
import { Modal } from "@/components/modal";

export function CrewNotifications() {
  const [open, setOpen] = useState(false);
  const notifications = useCrewRoom((state) => state.notifications);
  const watched = useCrewRoom((state) => state.watched);
  const followsDrop = useCrewRoom((state) => state.followsDrop);
  const markRead = useCrewRoom((state) => state.markRead);
  const inventory = useStore((state) => state.inventory);
  const cart = useStore((state) => state.cart);
  const soldOut = useStore((state) => state.soldOut);
  const reservation = useStore((state) => state.reservationEndsAt);
  const ready = useStore((state) => state.ready);
  const unread = notifications.filter((item) => !item.read).length;

  useEffect(() => {
    if (!ready || (!watched.length && !followsDrop)) return;
    const check = () => {
      const commerce = useStore.getState();
      const lowStock = mockCatalog.filter((item) => watched.includes(item.id) && stockStatus(availableStock(commerce, item)).tone === "low");
      useCrewRoom.getState().checkAlerts(Date.now(), lowStock.map(({ id }) => id));
    };
    check();
    const timer = window.setInterval(check, 10000);
    return () => window.clearInterval(timer);
  }, [ready, watched, followsDrop, inventory, cart, soldOut, reservation]);

  return <>
    <button type="button" className="icon-button crew-bell" aria-label={`Notificaciones Crew, ${unread} sin leer`} onClick={() => setOpen(true)}>
      <Bell size={19} aria-hidden="true" />{unread > 0 && <span aria-hidden="true">{unread}</span>}
    </button>
    <Modal open={open} onClose={() => setOpen(false)} className="crew-alert-dialog" titleId="crew-alert-title">
      <div className="crew-alert-content">
        <header><h2 id="crew-alert-title">Notificaciones Crew</h2><button type="button" className="icon-button" aria-label="Cerrar notificaciones" onClick={() => setOpen(false)}><X size={18} /></button></header>
        {unread > 0 && <button className="button button-muted" type="button" onClick={() => markRead()}>Marcar todas como leídas</button>}
        {notifications.length > 0 ? <ul>{notifications.map((item) => <li key={item.id}>
          <Link href={item.href} data-unread={!item.read} onClick={() => { markRead(item.id); setOpen(false); }}>
            <span><strong>{item.title}</strong><small>{item.detail}</small></span><ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </li>)}</ul> : <p>Tus avisos de drops y prendas desbloqueadas aparecerán aquí.</p>}
        <Link href="/crew" className="button button-outline" onClick={() => setOpen(false)}>Ir a Crew &amp; Stories</Link>
      </div>
    </Modal>
  </>;
}

"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Camera, Instagram, Menu, ShoppingBag, X } from "lucide-react";
import { MotionConfig } from "framer-motion";
import { useStore } from "@/store/useStore";
import { ROOM_STORAGE_KEY, useCrewRoom } from "@/store/useCrewRoom";
import { CartDrawer } from "./cart-drawer";
import { CrewNotifications } from "./crew/crew-notifications";

const menu = [
  { href: "/#tienda", label: "Tienda" },
  { href: "/probador", label: "Probador Virtual" },
  { href: "/crema-room", label: "CREMA ROOM", badge: "Club" },
  { href: "/crew", label: "Crew & Stories", dot: true },
  { href: "/custom", label: "Custom & Dotaciones" },
  { href: "/#archivo", label: "Archivo" },
];

export function Brand() {
  return <Link href="/" className="wordmark" aria-label="CREMA, inicio">CREMA<sup>®</sup><small>EST. 2018</small></Link>;
}

export function BetaShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const quantity = useStore((state) => state.cart.reduce((sum, line) => sum + line.quantity, 0));
  const setDrawer = useStore((state) => state.setDrawer);

  useEffect(() => {
    let alive = true;
    const sync = async () => {
      try {
        await Promise.all([useStore.persist?.rehydrate(), useCrewRoom.persist?.rehydrate()]);
      } finally {
        if (alive) {
          useStore.getState().expireReservation();
          useStore.getState().markReady();
          useCrewRoom.getState().storeAwards(useStore.getState().roomAwards);
        }
      }
    };
    void sync();
    const tick = () => useStore.getState().expireReservation();
    const timer = window.setInterval(tick, 1000);
    const onStorage = (event: StorageEvent) => {
      if (event.key === "crema-commercial-beta-v1" || event.key === ROOM_STORAGE_KEY) void sync();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", tick);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", tick);
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <div className="announcement">ENVÍOS A TODA COLOMBIA <span>•</span> ROPA CUSTOM &amp; DROPS LIMITADOS <span>•</span> EST. 2018</div>
      <header className="site-header">
        <div className="wrap header-inner">
          <Brand />
          <nav className={`site-nav ${menuOpen ? "nav-open" : ""}`} id="menu-crema" aria-label="Navegación principal">
            {menu.map(({ href, label, badge, dot }) => (
              <Link key={href} href={href} onClick={() => setMenuOpen(false)}>
                {label}{badge && <span className="nav-new">{badge}</span>}{dot && <span className="crew-nav-dot" aria-hidden="true" />}
              </Link>
            ))}
            <Link className="nav-admin mobile-admin" href="/admin" onClick={() => setMenuOpen(false)}>Demo Admin</Link>
          </nav>
          <div className="header-actions">
            <Link href="/admin" className="nav-admin desktop-admin">Demo Admin</Link>
            <CrewNotifications />
            <button type="button" className="cart-trigger" aria-label={`Abrir carrito, ${quantity} unidades`} onClick={() => { setMenuOpen(false); setDrawer(true); }}>
              <ShoppingBag size={19} aria-hidden="true" /><span>{quantity}</span>
            </button>
            <button type="button" className="icon-button menu-trigger" aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"} aria-expanded={menuOpen} aria-controls="menu-crema" onClick={() => setMenuOpen(!menuOpen)}>
              {menuOpen ? <X size={21} /> : <Menu size={21} />}
            </button>
          </div>
        </div>
      </header>
      <main id="contenido">{children}</main>
      <footer className="site-footer">
        <div className="wrap footer-inner">
          <div><Brand /><p>Streetwear independiente · Colombia</p></div>
          <div className="footer-links">
            <Link href="/probador"><Camera size={16} /> Probador Virtual</Link>
            <a href="https://www.instagram.com/crema.crew/" target="_blank" rel="noreferrer"><Instagram size={16} /> @crema.crew</a>
          </div>
        </div>
        <div className="wrap footer-bottom"><span>© CREMA ® · EST. 2018</span><span>Beta comercial</span></div>
      </footer>
      <CartDrawer />
    </MotionConfig>
  );
}

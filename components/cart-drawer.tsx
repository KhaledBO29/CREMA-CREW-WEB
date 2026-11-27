"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { Check, Clock3, Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { formatCOP, productsById } from "@/data/mockCatalog";
import { shippingRates, subtotalOf, useStore, type PaymentMethod, type Receipt, type ShippingZone } from "@/store/useStore";
import { Modal } from "./modal";

const methods: PaymentMethod[] = ["Nequi", "Wompi", "Transferencia"];
const zones = Object.keys(shippingRates) as ShippingZone[];

function Countdown({ endsAt }: { endsAt: number }) {
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)));
  useEffect(() => {
    const interval = window.setInterval(() => setRemaining(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))), 250);
    return () => window.clearInterval(interval);
  }, [endsAt]);
  const minutes = String(Math.floor(remaining / 60)).padStart(2, "0");
  const seconds = String(remaining % 60).padStart(2, "0");
  return <div className="reservation"><Clock3 size={17} /> Stock reservado por <strong>{minutes}:{seconds} min</strong></div>;
}

export function CartDrawer() {
  const { drawerOpen, cart, reservationEndsAt, setDrawer, setQuantity, startReservation, pay, ready } = useStore();
  return (
    <Modal open={drawerOpen} onClose={() => setDrawer(false)} titleId="carrito-titulo" className="cart-drawer">
      {drawerOpen && (
        <CartContent cart={cart} reservationEndsAt={reservationEndsAt} ready={ready} close={() => setDrawer(false)} setQuantity={setQuantity} startReservation={startReservation} pay={pay} />
      )}
    </Modal>
  );
}

type CartState = ReturnType<typeof useStore.getState>;
function CartContent({ cart, reservationEndsAt, ready, close, setQuantity, startReservation, pay }: Pick<CartState, "cart" | "reservationEndsAt" | "ready" | "setQuantity" | "startReservation" | "pay"> & { close: () => void }) {
  const [zone, setZone] = useState<ShippingZone>("Pasto");
  const [method, setMethod] = useState<PaymentMethod>("Nequi");
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState("");
  const subtotal = subtotalOf(cart);
  const reserved = reservationEndsAt !== null;
  return (
    <motion.div className="drawer-content" initial={{ x: "8%", opacity: 0.85 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.22 }}>
      <header className="drawer-header"><h2 id="carrito-titulo">Tu carrito</h2><button type="button" className="icon-button" autoFocus aria-label="Cerrar carrito" onClick={close}><X size={22} /></button></header>
      {receipt ? (
        <section className="drawer-empty drawer-receipt" aria-live="polite">
          <Check size={38} /><h3>Compra simulada completada</h3>
          <p>Pedido {receipt.id} · {receipt.method}</p><strong>{formatCOP(receipt.total)}</strong>
          {receipt.newPieces > 0 && <p>{receipt.newPieces === 1 ? "¡Una nueva pieza se añadió a tu CREMA ROOM!" : `¡${receipt.newPieces} nuevas piezas se añadieron a tu CREMA ROOM!`}</p>}
          <Link href="/crema-room" className="button button-primary" onClick={close}>Ir a mi CREMA ROOM</Link>
          <button className="button button-muted" onClick={close}>Seguir explorando</button>
        </section>
      ) : !cart.length ? (
        <section className="drawer-empty">
          <ShoppingBag size={38} /><h3>{ready ? "Tu carrito está vacío" : "Cargando carrito"}</h3>
          {error && <p role="alert">{error}</p>}
          <button className="button button-primary" onClick={close}>Seguir explorando</button>
        </section>
      ) : (
        <>
          <div className="drawer-lines">
            {reservationEndsAt !== null && <Countdown key={reservationEndsAt} endsAt={reservationEndsAt} />}
            {cart.map((line) => {
              const product = productsById[line.productId];
              return (
                <article key={`${line.productId}-${line.size}`} className="cart-line">
                  <Image src={product.images[0]} alt="" width={76} height={76} unoptimized />
                  <div><h3>{product.name}</h3><p>Talla {line.size} · {formatCOP(product.price)}</p>
                    <div className="quantity">
                      <button type="button" aria-label={`Quitar una unidad de ${product.name} talla ${line.size}`} onClick={() => { const result = setQuantity(line.productId, line.size, line.quantity - 1); setError(result.ok ? "" : result.message); }}><Minus size={14} /></button>
                      <output>{line.quantity}</output>
                      <button type="button" aria-label={`Sumar una unidad de ${product.name} talla ${line.size}`} onClick={() => { const result = setQuantity(line.productId, line.size, line.quantity + 1); setError(result.ok ? "" : result.message); }}><Plus size={14} /></button>
                      <button type="button" className="delete-line" aria-label={`Eliminar ${product.name} talla ${line.size}`} onClick={() => { setQuantity(line.productId, line.size, 0); setError(""); }}><Trash2 size={14} /></button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="drawer-totals">
            <label className="field"><span>Destino de envío</span><select value={zone} onChange={(event) => setZone(event.target.value as ShippingZone)}>{zones.map((value) => <option key={value}>{value}</option>)}</select></label>
            {reserved && <fieldset className="methods"><legend>Medio de pago simulado</legend>{methods.map((value) => <label key={value}><input type="radio" name="method" checked={method === value} onChange={() => setMethod(value)} /><span>{value}</span></label>)}</fieldset>}
            <div className="money-row"><span>Subtotal</span><span>{formatCOP(subtotal)}</span></div>
            <div className="money-row"><span>Envío</span><span>{formatCOP(shippingRates[zone])}</span></div>
            <div className="money-row total"><span>Total</span><strong>{formatCOP(subtotal + shippingRates[zone])}</strong></div>
            {error && <p role="alert" className="form-error">{error}</p>}
            {reserved ? (
              <button type="button" className="button button-primary full" onClick={() => {
                const result = pay(zone, method);
                if (!result.ok) return setError(result.message);
                setError("");
                setReceipt(result.receipt);
              }}>Simular pago con {method}</button>
            ) : (
              <button type="button" className="button button-primary full" onClick={() => { const result = startReservation(); setError(result.ok ? "" : result.message); }}>Reservar e ir al pago</button>
            )}
          </div>
        </>
      )}
    </motion.div>
  );
}

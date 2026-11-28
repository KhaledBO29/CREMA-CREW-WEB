"use client";

import Image from "next/image";
import Link from "next/link";
import { ClipboardList, Minus, Package, Plus } from "lucide-react";
import { mockCatalog, sizes } from "@/data/mockCatalog";
import { availableStock, stockStatus, useStore } from "@/store/useStore";
import { ProductStatus } from "./storefront";

const dateFormat = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" });

export function DemoAdmin() {
  const state = useStore();
  const products = mockCatalog.filter((product) => !product.previewOnly).map((product) => ({ product, stock: availableStock(state, product) }));
  const available = products.filter(({ stock }) => stockStatus(stock).tone !== "out").length;

  return (
    <section className="wrap page-section" aria-labelledby="admin-heading">
      <header className="page-heading">
        <p className="eyebrow">Gestión del catálogo · Beta</p>
        <h1 id="admin-heading">DEMO ADMIN<span>.</span></h1>
        <p>Ajusta unidades por talla y revisa las solicitudes de cotización de este navegador.</p>
      </header>
      <div className="admin-stats">
        <div className="panel"><Package size={20} /><span>Referencias disponibles</span><strong>{available}/{products.length}</strong></div>
        <div className="panel"><ClipboardList size={20} /><span>Solicitudes guardadas</span><strong>{state.quotes.length}</strong></div>
      </div>
      <div className="admin-grid">
        <section className="panel admin-inventory" aria-labelledby="inventory-title">
          <div className="admin-section-heading"><h2 id="inventory-title">Inventario por talla</h2><Link href="/probador" className="button button-outline">Ver probador</Link></div>
          {products.map(({ product, stock }) => {
            const realStock = state.inventory[product.id] ?? {};
            const forcedSoldOut = state.soldOut.includes(product.id);
            return (
              <article className="admin-product" key={product.id} aria-label={product.name}>
                <div className="admin-product-media"><Image src={product.images[0]} alt="" width={55} height={53} unoptimized /></div>
                <div className="admin-product-head"><h3>{product.name}</h3><ProductStatus stock={stock} /></div>
                <button className="button button-muted stock-toggle" type="button" aria-pressed={forcedSoldOut} disabled={!state.ready} onClick={() => state.toggleSoldOut(product.id)}>{forcedSoldOut ? "Volver a publicar" : "Marcar SOLD OUT"}</button>
                <div className="admin-sizes">
                  {sizes.filter((size) => size in realStock).map((size) => (
                    <div key={size} className="admin-size-control">
                      <span>{size}</span>
                      <div className="quantity">
                        <button type="button" disabled={!state.ready || !realStock[size]} aria-label={`Bajar stock de ${product.name} talla ${size}`} onClick={() => state.adjustStock(product.id, size, -1)}><Minus size={14} /></button>
                        <output aria-label={`Unidades talla ${size}`}>{realStock[size]}</output>
                        <button type="button" disabled={!state.ready || realStock[size] === 999} aria-label={`Subir stock de ${product.name} talla ${size}`} onClick={() => state.adjustStock(product.id, size, 1)}><Plus size={14} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </section>
        <section className="panel admin-quotes" aria-labelledby="requests-title">
          <div className="admin-section-heading"><h2 id="requests-title">Solicitudes Custom</h2></div>
          {state.quotes.length ? <div className="admin-quote-list">
            {state.quotes.map((quote) => <article className="admin-quote" key={quote.id}>
              <p className="eyebrow">{quote.type}</p>
              <h3>{quote.amount} unidades · {quote.garment}</h3>
              <p>{quote.description}</p>
              <time dateTime={quote.createdAt}>{dateFormat.format(new Date(quote.createdAt))}</time>
            </article>)}
          </div> : <p className="empty-state">{state.ready ? "Todavía no hay solicitudes guardadas." : "Cargando solicitudes…"}</p>}
        </section>
      </div>
    </section>
  );
}

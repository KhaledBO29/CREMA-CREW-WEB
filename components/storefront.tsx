"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, Bell, Camera, ScanLine, ShoppingBag, Sparkles, X } from "lucide-react";
import { formatCOP, mockCatalog, sizes, type Product, type Size, type Stock } from "@/data/mockCatalog";
import { availableStock, stockStatus, useStore } from "@/store/useStore";
import { Modal } from "./modal";

const filters = ["Todo", "En Stock", "Drops", "Agotados"] as const;
type Filter = (typeof filters)[number];

export function ProductStatus({ stock }: { stock: Stock }) {
  const status = stockStatus(stock);
  return <span className={`stock-badge ${status.tone}`}><i aria-hidden="true" />{status.text}</span>;
}

export function ProductCard({ product, stock, open, anchor }: { product: Product; stock: Stock; open: () => void; anchor?: string }) {
  const [flipped, setFlipped] = useState(false);
  const isAvailable = product.previewOnly || stockStatus(stock).tone !== "out";
  const [front, back] = product.images;
  return (
    <motion.article id={anchor} className="product-card" initial={{ opacity: 0.8, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
      <div className={`product-visual catalog-${product.id}${product.previewOnly ? " product-visual-photo" : ""}`}>
        {back ? (
        <button type="button" className={`product-photos ${flipped ? "is-flipped" : ""}`} aria-label={`Alternar vista de ${product.name}`} aria-pressed={flipped} onClick={() => setFlipped(!flipped)}>
          <Image src={front} alt={product.name} fill sizes="(min-width: 950px) 30vw, (min-width: 550px) 47vw, 95vw" unoptimized className="product-front" />
          <Image src={back} alt="" fill sizes="(min-width: 950px) 30vw, (min-width: 550px) 47vw, 95vw" unoptimized className="product-back" />
        </button>
        ) : (
          <button type="button" className="product-photos" aria-label={`Ver ${product.name}`} onClick={open}>
            <Image src={front} alt="" fill sizes="(min-width: 950px) 30vw, (min-width: 550px) 47vw, 95vw" unoptimized />
          </button>
        )}
        <div className="visual-labels">{product.previewOnly ? <span className="kind-badge">Prueba virtual</span> : <><ProductStatus stock={stock} /><span className="kind-badge">{product.demoPrice ? "Precio demo" : product.type}</span></>}</div>
      </div>
      <div className="product-info">
        <p className="product-category">{product.collection}</p>
        <button type="button" className="product-name" onClick={open}>{product.name}</button>
        {!product.previewOnly && <><strong className="product-price">{formatCOP(product.price)}</strong>
        <div className="size-preview" aria-label="Tallas disponibles">
          {sizes.filter((size) => size in stock).map((size) => <span key={size} className={(stock[size] ?? 0) > 0 ? "" : "unavailable"}>{size}</span>)}
        </div></>}
        <div className="card-actions">
          <button type="button" className="button button-muted" onClick={open}>Ver detalle</button>
          {isAvailable && <Link className="button button-try" href={`/probador?prenda=${product.id}`}><ScanLine size={16} /> Probar en mí</Link>}
        </div>
      </div>
    </motion.article>
  );
}

function ProductDetail({ product, stock, close }: { product: Product; stock: Stock; close: () => void }) {
  const [size, setSize] = useState<Size | null>(null);
  const [error, setError] = useState("");
  const addItem = useStore((state) => state.addItem);
  const activeSize = size && (stock[size] ?? 0) > 0 ? size : null;
  return (
    <div className="product-detail">
      <button type="button" className="icon-button close-detail" autoFocus aria-label="Cerrar detalle" onClick={close}><X size={22} /></button>
      <div className={`product-detail-art catalog-${product.id}${product.previewOnly ? " product-visual-photo" : ""}`}><Image src={product.images[0]} alt={product.name} width={460} height={440} unoptimized /></div>
      <div className="product-detail-body">
        {product.previewOnly ? <span className="kind-badge">Prueba virtual</span> : <ProductStatus stock={stock} />}
        <p className="product-category">{product.collection}</p>
        <h2 id="detalle-titulo">{product.name}</h2>
        <p>{product.description}</p>
        {product.previewOnly ? (
          <Link className="button button-primary full" href={`/probador?prenda=${product.id}`}><ScanLine size={16} /> Probar en mí</Link>
        ) : <>
        <strong className="product-price">{formatCOP(product.price)}</strong>
        <p className="product-fabric">{[product.fabric, product.demoPrice ? "Precio e inventario de demostración" : ""].filter(Boolean).join(" · ")}</p>
        <div className="size-picker" aria-label="Seleccionar talla">
          {sizes.filter((value) => value in stock).map((value) => (
            <button type="button" key={value} aria-pressed={activeSize === value} disabled={(stock[value] ?? 0) === 0} onClick={() => { setSize(value); setError(""); }}>{value}</button>
          ))}
        </div>
        {Object.keys(product.measurements).length > 0 && <details className="size-guide">
          <summary>Guía de tallas · cm</summary>
          <table><thead><tr><th>Talla</th><th>Ancho</th><th>Largo</th></tr></thead><tbody>
            {sizes.flatMap((value) => {
              const measure = product.measurements[value];
              return measure ? [<tr key={value}><th>{value}</th><td>{measure[0]}</td><td>{measure[1]}</td></tr>] : [];
            })}
          </tbody></table>
        </details>}
        {error && <p role="alert" className="form-error">{error}</p>}
        <button type="button" className="button button-primary full" disabled={!activeSize} onClick={() => {
          if (!activeSize) return;
          const result = addItem(product.id, activeSize);
          if (result.ok) close();
          else setError(result.message);
        }}><ShoppingBag size={17} /> Agregar al carrito</button>
        </>}
      </div>
    </div>
  );
}

export function Storefront() {
  const [filter, setFilter] = useState<Filter>("Todo");
  const [selected, setSelected] = useState<Product | null>(null);
  const state = useStore();
  const catalog = mockCatalog.map((product) => ({ product, stock: availableStock(state, product) }));
  const shown = catalog.filter(({ product, stock }) => {
    if (product.previewOnly) return filter === "Todo";
    const isAvailable = stockStatus(stock).tone !== "out";
    if (filter === "En Stock") return isAvailable;
    if (filter === "Agotados") return !isAvailable;
    if (filter === "Drops") return product.type === "DROP";
    return true;
  });
  const archived = catalog.filter(({ product, stock }) => product.archived || (product.type === "DROP" && stockStatus(stock).tone === "out"));

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <Image src="/media/crema-hero.webp" alt="" fill sizes="100vw" priority className="hero-photo" />
        <div className="hero-shade" />
        <div className="wrap hero-inner">
          <motion.div className="hero-content" initial={{ opacity: 0.85, y: 9 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.38 }}>
            <div className="hero-badge"><span /> CREMA ® · EST. 2018</div>
            <h1 id="hero-title">LA CALLE<br /> <em>ES NUESTRA.</em></h1>
            <p>Streetwear hecho en Colombia. Drops limitados y prendas hechas para llevar la calle contigo.</p>
            <div className="hero-actions">
              <a className="button button-primary" href="#tienda">Explorar Drop</a>
              <Link className="button button-outline" href="/probador"><Camera size={18} /> Probarme Ropa con mi Foto</Link>
            </div>
          </motion.div>
          <div className="photo-caption" aria-hidden="true"><span /> CREMA CREW · COLOMBIA</div>
        </div>
      </section>
      <div className="wrap store-experiences">
        <Link className="panel store-experience" href="/crema-room"><Sparkles size={21} /><span><strong>CREMA ROOM</strong><small>Viste tu avatar con las prendas que colecciones.</small></span><ArrowUpRight size={17} /></Link>
        <Link className="panel store-experience" href="/crew"><Bell size={21} /><span><strong>Crew &amp; Stories</strong><small>Lee las historias y sigue el próximo drop.</small></span><ArrowUpRight size={17} /></Link>
      </div>
      <section id="tienda" className="wrap catalog-section" aria-labelledby="tienda-titulo">
        <div className="section-heading">
          <div><p className="eyebrow">Tienda CREMA</p><h2 id="tienda-titulo">EL DROP<span>.</span></h2></div>
          <div className="filter-list" aria-label="Filtros del catálogo">
            {filters.map((value) => <button type="button" key={value} className={value === filter ? "active" : ""} aria-pressed={value === filter} onClick={() => setFilter(value)}>{value}</button>)}
          </div>
        </div>
        <div className="product-grid">{shown.map(({ product, stock }) => <ProductCard key={product.id} anchor={`prenda-${product.id}`} product={product} stock={stock} open={() => setSelected(product)} />)}</div>
        {!shown.length && <p className="empty-state">No hay prendas para este filtro.</p>}
      </section>
      <section id="archivo" className="archive-section">
        <div className="wrap">
          <div className="section-heading"><div><p className="eyebrow">Drops anteriores</p><h2>ARCHIVO<span>.</span></h2></div></div>
          <div className="product-grid">{archived.map(({ product, stock }) => <ProductCard key={product.id} product={product} stock={stock} open={() => setSelected(product)} />)}</div>
        </div>
      </section>
      <Modal open={selected !== null} onClose={() => setSelected(null)} titleId="detalle-titulo" className="detail-modal">
        {selected && <ProductDetail key={selected.id} product={selected} stock={availableStock(state, selected)} close={() => setSelected(null)} />}
      </Modal>
    </>
  );
}

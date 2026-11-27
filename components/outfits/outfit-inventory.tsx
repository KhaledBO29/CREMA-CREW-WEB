"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Images, ShoppingBag, X } from "lucide-react";
import { formatCOP, productsById, sizes, type Size } from "@/data/mockCatalog";
import { loadOutfits, outfitName, outfitSlots, type SavedOutfit } from "@/lib/tryon/outfit-storage";
import { availableStock, useStore, type CartLine } from "@/store/useStore";
import { Modal } from "@/components/modal";
import { OutfitLinks } from "./outfit-links";

function Preview({ outfit }: { outfit: SavedOutfit }) {
  const [source, setSource] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(outfit.preview);
    const frame = window.requestAnimationFrame(() => setSource(url));
    return () => {
      window.cancelAnimationFrame(frame);
      URL.revokeObjectURL(url);
    };
  }, [outfit.preview]);
  return <div className="outfit-card-image">{source && <Image src={source} alt={`Vista de ${outfitName(outfit)}`} fill unoptimized sizes="(max-width: 650px) 48vw, 320px" />}</div>;
}

export function OutfitInventory() {
  const store = useStore();
  const [outfits, setOutfits] = useState<SavedOutfit[]>();
  const [selected, setSelected] = useState<number[]>([]);
  const [chosen, setChosen] = useState<Record<string, Size | undefined>>({});
  const [checkout, setCheckout] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    void loadOutfits().then((items) => {
      if (!cancelled) setOutfits(items.sort((a, b) => b.id - a.id));
    }).catch(() => {
      if (!cancelled) setError("No pude cargar los conjuntos en este navegador.");
    });
    return () => { cancelled = true; };
  }, []);
  const selectedItems = outfits?.filter(({ id }) => selected.includes(id)) ?? [];

  function toggle(id: number) {
    setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  }
  function confirm() {
    const lines: CartLine[] = [];
    for (const outfit of selectedItems) {
      for (const { id } of outfitSlots) {
        const productId = outfit.pieces[id];
        if (!productId) continue;
        const size = chosen[`${outfit.id}:${id}`];
        if (!size) {
          setError(`Elige todas las tallas de ${outfitName(outfit)}.`);
          return;
        }
        lines.push({ productId, size, quantity: 1 });
      }
    }
    const result = useStore.getState().addItems(lines);
    if (!result.ok) setError(result.message);
    else {
      setCheckout(false);
      setSelected([]);
      setChosen({});
      setError("");
    }
  }

  return <section className="wrap page-section">
    <header className="page-heading">
      <p className="eyebrow">Inventario personal</p><h1>MIS <span>CONJUNTOS.</span></h1>
      <p>Compara tus conjuntos, marca los que te gustan y elige la talla de cada prenda.</p>
    </header>
    <OutfitLinks current="/inventario" />
    {outfits?.length ? <>
      <div className="outfit-inventory-bar">
        <span aria-live="polite">{selected.length} {selected.length === 1 ? "conjunto seleccionado" : "conjuntos seleccionados"}</span>
        <button type="button" className="button button-primary" disabled={!selected.length || !store.ready} onClick={() => { setError(""); setCheckout(true); }}>
          <ShoppingBag size={17} /> Elegir tallas
        </button>
      </div>
      <div className="outfit-inventory-grid">
        {outfits.map((outfit) => {
          const products = outfitSlots.flatMap(({ id }) => {
            const product = productsById[outfit.pieces[id] ?? ""];
            return product ? [product] : [];
          });
          return <article key={outfit.id} className="panel outfit-card" data-selected={selected.includes(outfit.id)}>
            <Preview outfit={outfit} />
            <div className="outfit-card-info">
              <label><input type="checkbox" checked={selected.includes(outfit.id)} onChange={() => toggle(outfit.id)} /> <strong>{outfitName(outfit)}</strong></label>
              <ul>{products.map((product) => <li key={product.id}>{product.name}</li>)}</ul>
              {products.every((product) => !product.previewOnly) &&
                <p className="product-price">{formatCOP(products.reduce((amount, product) => amount + product.price, 0))}</p>}
            </div>
          </article>;
        })}
      </div>
    </> : <div className="panel outfit-empty">
      <Images size={34} aria-hidden="true" />
      <p>{error || (outfits ? "Aún no tienes conjuntos guardados." : "Cargando tus conjuntos…")}</p>
      <Link href="/probador/conjunto" className="button button-primary">Armar conjunto</Link>
    </div>}
    <Modal open={checkout} onClose={() => setCheckout(false)} className="outfit-sizes-dialog" titleId="outfit-checkout-title">
      {checkout && <form className="outfit-checkout" onSubmit={(event) => { event.preventDefault(); confirm(); }}>
        <header><h2 id="outfit-checkout-title">Elige tus tallas</h2>
          <button type="button" className="icon-button" aria-label="Cerrar selector de tallas" onClick={() => setCheckout(false)}><X size={20} /></button>
        </header>
        {selectedItems.map((outfit) => <fieldset className="outfit-size-group" key={outfit.id}>
          <legend>{outfitName(outfit)}</legend>
          {outfitSlots.map(({ id, label }) => {
            const productId = outfit.pieces[id];
            if (!productId) return null;
            const product = productsById[productId];
            const stock = product ? availableStock(store, product) : {};
            const options = product?.previewOnly ? [] : sizes.filter((item) => (stock[item] ?? 0) > 0);
            const key = `${outfit.id}:${id}`;
            return <label key={id} className="field">
              <span id={`outfit-size-label-${key}`}>{label} · {product?.name ?? "Prenda no disponible"}</span>
              <select aria-labelledby={`outfit-size-label-${key}`} value={chosen[key] ?? ""} required
                disabled={!options.length} onChange={(event) => {
                  const value = event.target.value as Size | "";
                  setChosen((current) => ({ ...current, [key]: value || undefined }));
                  setError("");
                }}>
                <option value="">{options.length ? "Selecciona talla" : "Sin tallas disponibles"}</option>
                {options.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>;
          })}
        </fieldset>)}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="button button-primary"><ShoppingBag size={17} /> Agregar conjuntos al carrito</button>
      </form>}
    </Modal>
  </section>;
}

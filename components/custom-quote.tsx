"use client";

import { useState, type FormEvent } from "react";
import { Check, Layers3, MessageCircle, Save, Shirt, UsersRound } from "lucide-react";
import { useStore, type Quote } from "@/store/useStore";

const requestTypes = ["Ropa Personalizada", "Dotación Empresarial/Deportiva", "Estampados al por Mayor"];
const garments = ["Camisetas", "Hoodies", "Chaquetas", "Jerseys", "Accesorios", "Otra prenda"];

export function CustomQuote({ whatsappNumber }: { whatsappNumber: string }) {
  const [review, setReview] = useState<Quote | null>(null);
  const [error, setError] = useState("");
  const quotes = useStore((state) => state.quotes);
  const saveQuote = useStore((state) => state.saveQuote);
  const saved = review ? quotes.some((quote) => quote.id === review.id) : false;
  const recipient = whatsappNumber.replace(/\D/g, "");
  const message = review
    ? ["Hola, CREMA ®. Quiero cotizar un pedido.", `Tipo de pedido: ${review.type}`, `Prenda: ${review.garment}`, `Cantidad estimada: ${review.amount}`, `Descripción: ${review.description}`].join("\n")
    : "";

  function createReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const type = String(fields.get("type"));
    const garment = String(fields.get("garment"));
    const amount = Number(fields.get("amount"));
    const description = String(fields.get("description") ?? "").trim();
    if (!requestTypes.includes(type) || !garments.includes(garment) || !Number.isInteger(amount) || amount < 1 || amount > 5000 || description.length < 10 || description.length > 900) {
      setError("Revisa los datos e incluye una descripción de 10 a 900 caracteres.");
      return;
    }
    setError("");
    setReview({ id: crypto.randomUUID(), type, garment, amount, description, createdAt: new Date().toISOString() });
  }

  return (
    <section className="wrap page-section" aria-labelledby="custom-heading">
      <header className="page-heading">
        <p className="eyebrow">CREMA ® · Pedidos por encargo</p>
        <h1 id="custom-heading">CUSTOM <span>&amp;</span><br />DOTACIONES<span>.</span></h1>
        <p>Prendas personalizadas para academias de MMA, colectivos, artistas, equipos deportivos y empresas.</p>
      </header>
      <div className="operations-grid">
        <aside className="quote-aside" aria-label="Tipos de pedidos">
          <div className="panel service-card"><Shirt /><div><h2>Ropa personalizada</h2><p>Arma una prenda o una cápsula con tu gráfica.</p></div></div>
          <div className="panel service-card"><UsersRound /><div><h2>Dotaciones</h2><p>Coordina prendas para tu equipo, academia o empresa.</p></div></div>
          <div className="panel service-card"><Layers3 /><div><h2>Estampados por volumen</h2><p>Describe la gráfica, la prenda y la cantidad que necesitas.</p></div></div>
        </aside>
        <div className="quote-main">
          <form className="panel quote-form" onSubmit={createReview} onChange={() => { setReview(null); setError(""); }}>
            <h2>Arma tu solicitud</h2>
            <div className="quote-fields">
              <label className="field"><span>Tipo de pedido</span><select name="type">{requestTypes.map((type) => <option key={type}>{type}</option>)}</select></label>
              <label className="field"><span>Tipo de prenda</span><select name="garment">{garments.map((garment) => <option key={garment}>{garment}</option>)}</select></label>
              <label className="field"><span>Cantidad estimada</span><input name="amount" type="number" min="1" max="5000" defaultValue="12" required /></label>
              <label className="field quote-description"><span>Cuéntanos qué necesitas</span><textarea name="description" minLength={10} maxLength={900} required placeholder="Ej. 30 camisetas negras para una academia, con estampa frontal y tallas S a XL." /></label>
            </div>
            {error && <p role="alert" className="form-error">{error}</p>}
            <button type="submit" className="button button-primary">Preparar cotización</button>
          </form>
          {review && <section className="panel quote-review" aria-live="polite">
            <h2>Resumen para cotizar</h2>
            <p>{review.amount} unidades · {review.garment} · {review.type}</p>
            <div className="quote-text">{review.description}</div>
            <div className="quote-actions">
              <a className="button button-primary" href={`https://wa.me/${recipient}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer"><MessageCircle size={16} /> {recipient ? "Enviar a WhatsApp de CREMA" : "Compartir por WhatsApp"}</a>
              <button className="button button-muted" type="button" disabled={saved} onClick={() => saveQuote(review)}>{saved ? <Check size={16} /> : <Save size={16} />}{saved ? "Solicitud guardada" : "Guardar solicitud"}</button>
            </div>
            {saved && <p className="notice">Guardada en este navegador. Ya puedes verla en Demo Admin.</p>}
          </section>}
        </div>
      </div>
    </section>
  );
}

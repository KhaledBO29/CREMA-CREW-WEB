"use client";

import { useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight, Bell, Check, Star, X } from "lucide-react";
import { crewStories, nextDrop } from "@/data/crew";
import { useCrewRoom } from "@/store/useCrewRoom";
import { Modal } from "@/components/modal";

const dropDate = new Date(nextDrop.date);
const dropLabel = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "long", timeStyle: "short", timeZone: "America/Bogota",
}).format(dropDate);

function subscribeClock(update: () => void) {
  const interval = window.setInterval(update, 1000);
  return () => window.clearInterval(interval);
}

function DropCountdown() {
  const now = useSyncExternalStore(subscribeClock, () => Math.floor(Date.now() / 1000), () => 0);
  if (!now) return <p className="crew-drop-clock">Cargando cuenta regresiva…</p>;
  const remaining = Math.max(0, Math.ceil(dropDate.getTime() / 1000) - now);
  if (!remaining) return <p className="crew-drop-clock">Lanzamiento de demostración disponible</p>;
  const parts = [
    { value: Math.floor(remaining / 86400), label: "Días" },
    { value: Math.floor(remaining / 3600) % 24, label: "Horas" },
    { value: Math.floor(remaining / 60) % 60, label: "Min" },
    { value: remaining % 60, label: "Seg" },
  ];
  return <dl className="crew-drop-clock" aria-label="Tiempo hasta el próximo drop">{parts.map(({ value, label }) =>
    <div key={label}><dt>{label}</dt><dd>{String(value).padStart(2, "0")}</dd></div>
  )}</dl>;
}

export function CrewStories() {
  const [story, setStory] = useState<number | null>(null);
  const followsDrop = useCrewRoom((state) => state.followsDrop);
  const vip = useCrewRoom((state) => state.vip);
  const followDrop = useCrewRoom((state) => state.followDrop);
  const toggleVip = useCrewRoom((state) => state.toggleVip);
  const active = story !== null ? crewStories[story] : undefined;
  const openStory = (id: string) => setStory(crewStories.findIndex((item) => item.id === id));
  function step(offset: number) {
    setStory((current) => current === null ? null : (current + offset + crewStories.length) % crewStories.length);
  }

  return <section className="wrap page-section crew-page">
    <header className="page-heading crew-heading">
      <p className="eyebrow">Comunidad CREMA</p>
      <h1>CREW <span>&amp; STORIES.</span></h1>
      <p>Las historias detrás de las prendas y lo que viene para la Crew.</p>
    </header>

    <section className="crew-reels" aria-label="Historias de la Crew">
      {crewStories.map((item) => <button key={item.id} type="button" className="crew-reel" onClick={() => openStory(item.id)}>
        <span><Image src={item.image} alt="" fill sizes="86px" unoptimized /></span><strong>{item.label}</strong>
      </button>)}
    </section>

    <section id="proximo-drop" className="panel crew-drop" aria-labelledby="crew-drop-title">
      <div className="crew-drop-image"><Image src="/catalog/crema/hoodie-rosas-azul.webp" alt="Detalle del bordado azul de CREMA" fill sizes="(min-width: 800px) 48vw, 100vw" unoptimized /></div>
      <div className="crew-drop-body">
        <p className="eyebrow">Próximo drop · Demo</p><h2 id="crew-drop-title">{nextDrop.name}<span>.</span></h2>
        <time dateTime={nextDrop.date}>{dropLabel} · Colombia</time>
        <DropCountdown />
        <button className="button button-primary" type="button" aria-pressed={followsDrop} onClick={followDrop}>
          {followsDrop ? <Check size={18} /> : <Bell size={18} />} {followsDrop ? "Recordatorio activado" : "Notificarme primero"}
        </button>
      </div>
    </section>

    <section className="crew-wall" aria-labelledby="crew-wall-title">
      <div className="section-heading"><h2 id="crew-wall-title">DESDE LA CREW<span>.</span></h2></div>
      <div className="crew-wall-grid">
        {crewStories.filter(({ id }) => id !== "lanzamiento").map((item) => <article className="panel crew-post" key={item.id}>
          <div className="crew-post-image"><Image src={item.image} alt="" fill sizes="(min-width: 900px) 25vw, 50vw" unoptimized /></div>
          <div><p className="eyebrow">{item.label}</p><h3>{item.title}</h3><p>{item.text}</p>
            <Link href={item.href} className="button button-muted">{item.action} <ArrowUpRight size={16} /></Link></div>
        </article>)}
      </div>
    </section>

    <section className="panel crew-vip" aria-labelledby="crew-vip-title">
      <div><h2 id="crew-vip-title"><Star size={21} /> Lista VIP</h2><p>Recibe avisos de drops secretos y lanzamientos en la campana de este navegador.</p></div>
      <button type="button" className="button button-primary" aria-pressed={vip} onClick={toggleVip}>{vip ? "Suscripción VIP activa" : "Unirme a la lista VIP"}</button>
    </section>

    <Modal open={story !== null} onClose={() => setStory(null)} className="crew-story-dialog" titleId="crew-story-title">
      {active && <div className="crew-story" onKeyDown={(event) => {
        if (event.key === "ArrowLeft") step(-1);
        if (event.key === "ArrowRight") step(1);
      }}>
        <Image className="crew-story-image" src={active.image} alt="" fill sizes="550px" unoptimized />
        <div className="crew-story-progress" aria-label={`Historia ${(story ?? 0) + 1} de ${crewStories.length}`}>{crewStories.map(({ id }, index) => <span key={id} data-current={index <= (story ?? 0)} />)}</div>
        <button type="button" className="icon-button crew-story-close" aria-label="Cerrar historia" onClick={() => setStory(null)} autoFocus><X size={22} /></button>
        <div className="crew-story-copy" aria-live="polite"><p className="eyebrow">{active.label}</p><h2 id="crew-story-title">{active.title}</h2><p>{active.text}</p>
          <Link href={active.href} className="button button-primary" onClick={() => setStory(null)}>{active.action}</Link>
        </div>
        <div className="crew-story-nav">
          <button type="button" className="icon-button" aria-label="Historia anterior" onClick={() => step(-1)}><ArrowLeft size={19} /></button>
          <button type="button" className="icon-button" aria-label="Siguiente historia" onClick={() => step(1)}><ArrowRight size={19} /></button>
        </div>
      </div>}
    </Modal>
  </section>;
}

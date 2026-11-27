"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Bell, Camera, Check, LockKeyhole, Shirt, Sparkles } from "lucide-react";
import { mockCatalog, productsById, type Product } from "@/data/mockCatalog";
import { productStoryLink } from "@/data/crew";
import { useCrewRoom, type Avatar, type RoomSlot } from "@/store/useCrewRoom";
import { availableStock, stockStatus, useStore } from "@/store/useStore";
import { RoomAvatar, RoomScene } from "./room-art";

const styles = [
  { id: "boy", label: "Chico", name: "Street Studio Boy" },
  { id: "girl", label: "Chica", name: "CREMA Loft Girl" },
] as const;
const skinTones = [
  { name: "Claro", value: "#f2c6a7" }, { name: "Durazno", value: "#df9e77" }, { name: "Miel", value: "#b97c57" },
  { name: "Canela", value: "#8f533c" }, { name: "Ébano", value: "#59352d" },
];
const hairColors = [
  { name: "Negro", value: "#221917" }, { name: "Castaño", value: "#613b2f" }, { name: "Cobre", value: "#a9523d" },
  { name: "Rubio", value: "#c79653" }, { name: "Plata", value: "#c1b6c3" },
];
const hairStyles = ["fade", "trenzas", "mullet", "largo", "ondas"] as const satisfies readonly Avatar["hair"][];
const expressions = ["seria", "sonrisa", "guiño"] as const satisfies readonly Avatar["expression"][];
const roomCatalog = mockCatalog.filter((product) => !product.previewOnly);
const unlockedDate = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeZone: "America/Bogota" });

function Swatches({ title, options, value, onChange }: {
  title: string; options: typeof skinTones; value: string; onChange: (value: string) => void;
}) {
  return <fieldset className="room-swatches">
    <legend>{title}</legend>
    {options.map((option) => <button key={option.value} type="button" title={option.name} aria-label={`${title} · ${option.name}`}
      aria-pressed={option.value === value} style={{ background: option.value }} onClick={() => onChange(option.value)} />)}
  </fieldset>;
}

export function CremaRoom({ initialItem }: { initialItem?: string }) {
  const room = useCrewRoom();
  const commerce = useStore();
  const [demo, setDemo] = useState<"off" | "0" | "3" | "6">("off");
  const [demoEquipped, setDemoEquipped] = useState<Partial<Record<RoomSlot, string>>>({});
  const [selectedId, setSelectedId] = useState(initialItem);
  const simulated = demo !== "off";
  const unlocked = simulated ? roomCatalog.slice(0, Number(demo)) : roomCatalog.filter((product) => room.unlocked[product.id]);
  const equipped = simulated ? demoEquipped : room.equipped;
  const selected = unlocked.find(({ id }) => id === selectedId);
  const level = unlocked.length >= 6 ? "Leyenda CREMA" : unlocked.length >= 3 ? "Coleccionista" : "Novato Crew";
  const hasStock = (product: Product) => stockStatus(availableStock(commerce, product)).tone !== "out";

  function selectItem(product: Product) {
    setSelectedId(product.id);
    if (simulated) {
      setDemoEquipped((current) => ({ ...current, [product.roomAsset2D.slot]: product.id }));
    } else if (equipped[product.roomAsset2D.slot] !== product.id) {
      room.equip(product.id);
    }
  }

  return <section className="wrap page-section room-page">
    <header className="page-heading room-heading">
      <p className="eyebrow">Club CREMA</p>
      <h1>CREMA <span>ROOM.</span></h1>
      <p>Empieza a llenar tu habitación con lo más exclusivo de CREMA CREW.</p>
      <div className="room-level"><Sparkles size={16} aria-hidden="true" /> <strong>{level}</strong> <span>{unlocked.length}/{roomCatalog.length} piezas{simulated ? " · Demo" : ""}</span></div>
    </header>
    <div className="room-layout">
      <section className="room-stage panel" aria-labelledby="room-stage-title">
        <header className="room-stage-header">
          <div><h2 id="room-stage-title">{styles.find(({ id }) => id === room.room)?.name}</h2><p>Elige una pieza del perchero para vestir tu avatar.</p></div>
          <label className="field room-demo"><span id="room-demo-label">Simular progreso de compras (Demo)</span>
            <select aria-labelledby="room-demo-label" value={demo} onChange={(event) => {
              setDemo(event.target.value as typeof demo);
              setDemoEquipped({});
              setSelectedId(undefined);
            }}>
              <option value="off">Mi colección</option><option value="0">Cuarto vacío · 0</option>
              <option value="3">Colección media · 3</option><option value="6">Habitación full exclusiva · 6</option>
            </select>
          </label>
        </header>
        <div className="room-scene" data-room={room.room}>
          <RoomScene room={room.room} />
          <RoomAvatar avatar={room.avatar} body={productsById[equipped.body ?? ""]} head={productsById[equipped.head ?? ""]} />
          <div className="room-rack" aria-label="Perchero de prendas desbloqueadas">
            {unlocked.map((product) => <button key={product.id} type="button" title={product.name} aria-label={`Equipar ${product.name}`}
              aria-pressed={equipped[product.roomAsset2D.slot] === product.id} onClick={() => selectItem(product)}>
              <Image src={product.roomAsset2D.src} alt="" fill sizes="(max-width: 730px) 12vw, 85px" unoptimized />
            </button>)}
            {!unlocked.length && <span>Tu perchero está vacío</span>}
          </div>
        </div>
        {selected ? (
          <article className="room-item-detail" aria-live="polite">
            <div><p className="eyebrow">{selected.type === "DROP" ? "Edición limitada · Drop CREMA" : "Colección CREMA"}</p><h3>{selected.name}</h3>
              <p>{simulated ? "Pieza de demostración" : `Obtenida el ${unlockedDate.format(new Date(room.unlocked[selected.id]))}`}</p></div>
            <div className="room-actions">
              {hasStock(selected) ? <Link className="button button-primary" href={`/probador?prenda=${selected.id}`}><Camera size={17} /> Probar en mi foto real</Link>
                : <Link className="button button-muted" href={productStoryLink(selected.id)}>Ver ficha de la prenda</Link>}
              {equipped[selected.roomAsset2D.slot] === selected.id && <button type="button" className="button button-muted" onClick={() => {
                if (simulated) setDemoEquipped((current) => ({ ...current, [selected.roomAsset2D.slot]: undefined }));
                else room.equip(selected.id);
              }}>Quitar del avatar</button>}
            </div>
          </article>
        ) : <p className="room-stage-caption">{simulated ? "Vista de demostración. Cambia de nivel para ver cómo se llena el cuarto." : "Las compras completadas en la beta desbloquean las prendas de tu cuarto."}</p>}
      </section>

      <section className="panel room-editor" aria-labelledby="room-editor-title">
        <h2 id="room-editor-title">Personaliza tu cuarto</h2>
        <fieldset className="room-options"><legend>Estilo de habitación</legend>
          {styles.map((style) => <button key={style.id} type="button" className="button button-muted" aria-pressed={room.room === style.id} onClick={() => room.setRoom(style.id)}>
            <span>{style.label}</span><small>{style.name}</small>
          </button>)}
        </fieldset>
        <h2>Tu avatar 2D</h2>
        <fieldset className="room-options"><legend>Silueta</legend>
          {styles.map((style) => <button key={style.id} className="button button-muted" type="button" aria-pressed={room.avatar.silhouette === style.id}
            onClick={() => room.updateAvatar({ silhouette: style.id })}>{style.label}</button>)}
        </fieldset>
        <Swatches title="Tono de piel" options={skinTones} value={room.avatar.skin} onChange={(skin) => room.updateAvatar({ skin })} />
        <label className="field"><span>Corte de cabello</span><select value={room.avatar.hair} onChange={(event) => room.updateAvatar({ hair: event.target.value as Avatar["hair"] })}>
          {hairStyles.map((style) => <option key={style}>{style}</option>)}
        </select></label>
        <Swatches title="Color de cabello" options={hairColors} value={room.avatar.hairColor} onChange={(hairColor) => room.updateAvatar({ hairColor })} />
        <label className="field"><span>Expresión</span><select value={room.avatar.expression} onChange={(event) => room.updateAvatar({ expression: event.target.value as Avatar["expression"] })}>
          {expressions.map((expression) => <option key={expression}>{expression}</option>)}
        </select></label>
        <label className="room-glasses"><input type="checkbox" checked={room.avatar.glasses} onChange={(event) => room.updateAvatar({ glasses: event.target.checked })} /> Gafas</label>
      </section>
    </div>

    <section className="room-closet" aria-labelledby="room-closet-title">
      <div className="room-closet-heading"><h2 id="room-closet-title"><Shirt size={24} /> La colección</h2><Link href="/crew" className="button button-muted">Crew &amp; Stories <ArrowUpRight size={16} /></Link></div>
      <div className="room-collection">
        {roomCatalog.map((product) => {
          const owned = unlocked.some(({ id }) => id === product.id);
          const isEquipped = equipped[product.roomAsset2D.slot] === product.id;
          const available = hasStock(product);
          const watched = room.watched.includes(product.id);
          return <article key={product.id} className={`panel room-piece ${owned ? "" : "room-piece-locked"}`}>
            <div className="room-piece-art">
              <Image src={product.roomAsset2D.src} alt="" fill sizes="(max-width: 730px) 42vw, 200px" unoptimized />
              {owned ? <Check size={18} aria-label="Desbloqueada" /> : <LockKeyhole size={16} aria-label="Bloqueada" />}
            </div>
            <h3>{product.name}</h3>
            {owned ? <button type="button" className={`button full ${isEquipped ? "button-muted" : "button-primary"}`} aria-pressed={isEquipped} onClick={() => selectItem(product)}>{isEquipped ? "Equipada" : "Equipar"}</button> : <>
              <Link className="button button-muted full" href={available ? productStoryLink(product.id) : product.archived ? "/#archivo" : productStoryLink(product.id)}>{available ? "Conseguir en tienda" : product.archived ? "Agotada · Archivo" : "Ver prenda agotada"}</Link>
              {available && <button type="button" className="room-watch" aria-pressed={watched} onClick={() => room.toggleWatch(product.id)}><Bell size={14} /> {watched ? "Siguiendo" : "Avisarme si queda poco"}</button>}
            </>}
          </article>;
        })}
      </div>
    </section>
  </section>;
}

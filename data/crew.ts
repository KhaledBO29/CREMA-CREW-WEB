export const nextDrop = {
  id: "night-shift",
  name: "Night Shift",
  date: "2026-12-12T19:00:00-05:00",
};

export const crewStories = [
  { id: "drop", label: "Detrás del Drop", title: "Icon Bootleg", text: "Una gráfica de culto, corte amplio y algodón pesado. La camiseta toma códigos de los bootlegs de gira y los lleva a la calle.", image: "/catalog/icon-bootleg.svg", href: "/probador?prenda=icon-bootleg", action: "Probar la camiseta" },
  { id: "taller", label: "Taller & Telas", title: "Denim por piezas", text: "El contraste entre paneles y bolsillos hace que el frente y las mangas se lean como un collage de denim.", image: "/catalog/crema/chaqueta-denim-patchwork.webp", href: "/probador?prenda=chaqueta-denim-patchwork", action: "Probar la chaqueta" },
  { id: "tarima", label: "En Tarima", title: "De la calle a la tarima", text: "Ropa para moverte entre estudio, ensayo y escenario. El mismo outfit cambia con lo que le pones encima.", image: "/media/crema-hero.webp", href: "/#tienda", action: "Explorar la tienda" },
  { id: "lanzamiento", label: "Próximo lanzamiento", title: "Night Shift", text: "Una muestra de cómo se anunciará el próximo drop. Sigue el lanzamiento para recibir una alerta en la campana de la Crew.", image: "/catalog/crema/hoodie-rosas-azul.webp", href: "/crew#proximo-drop", action: "Ver el lanzamiento" },
  { id: "custom", label: "Custom & Combate", title: "Una pieza para tu Crew", text: "Elige una base, cuéntanos qué quieres bordar o estampar y armamos una propuesta para tu equipo.", image: "/catalog/crazy-boys.svg", href: "/custom", action: "Ver Custom & Dotaciones" },
];

export function productStoryLink(id: string) {
  return `/?prenda=${encodeURIComponent(id)}#tienda`;
}

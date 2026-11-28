import Link from "next/link";

const destinations = [
  { href: "/probador", label: "Una prenda" },
  { href: "/probador/conjunto", label: "Armar conjunto" },
  { href: "/inventario", label: "Mis conjuntos" },
] as const;

export function OutfitLinks({ current }: { current: (typeof destinations)[number]["href"] }) {
  return <nav className="outfit-links" aria-label="Opciones del probador">
    {destinations.map(({ href, label }) => <Link key={href} href={href} aria-current={current === href ? "page" : undefined}
      className={`button ${current === href ? "button-primary" : "button-muted"}`}>{label}</Link>)}
  </nav>;
}

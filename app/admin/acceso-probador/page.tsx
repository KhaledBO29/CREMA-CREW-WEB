import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Acceso Admin al probador", robots: { index: false, follow: false } };

export default async function TryOnAccess({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <section className="wrap page-section">
    <div className="page-heading"><h1>ACCESO <span>ADMIN.</span></h1></div>
    <form action="/api/try-on/admin" method="post" className="panel" style={{ display: "grid", gap: ".85rem", maxWidth: 420 }}>
      <label className="field"><span>Clave de administrador</span><input name="key" type="password" autoComplete="current-password" required maxLength={512} /></label>
      {error === "1" && <p role="alert" className="form-error">La clave no coincide.</p>}
      <button type="submit" className="button button-primary">Entrar al probador</button>
      <Link href="/probador" className="button button-muted">Volver al probador</Link>
    </form>
  </section>;
}

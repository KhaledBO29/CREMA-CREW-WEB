-- Datos ficticios para desarrollo. Se pueden cargar más de una vez sin reiniciar el stock.
begin;

insert into public.products (
  slug, name, description, technical_specs, price, type, status,
  images, tryon_garment_url, garment_category
) values
  (
    'tee-concreto', 'Tee Concreto', 'Camiseta pesada de corte amplio.',
    '{"gramaje_g_m2": 240, "composicion": "100% algodón", "fit": "oversize"}',
    109000, 'DROP', 'AVAILABLE',
    array['https://placehold.co/800x1000/171717/FAFAFA/png?text=Tee+Concreto+On-model',
          'https://placehold.co/800x1000/262626/FAFAFA/png?text=Tee+Concreto+Flat-lay'],
    'https://placehold.co/640x800/171717/FAFAFA/png?text=Tee+Concreto', 'UPPER_BODY'
  ),
  (
    'hoodie-taller', 'Hoodie Taller', 'Buzo con capucha y hombros caídos.',
    '{"gramaje_g_m2": 420, "composicion": "80% algodón, 20% poliéster", "fit": "boxy"}',
    239000, 'STOCK', 'AVAILABLE',
    array['https://placehold.co/800x1000/171717/FAFAFA/png?text=Hoodie+Taller+On-model',
          'https://placehold.co/800x1000/262626/FAFAFA/png?text=Hoodie+Taller+Flat-lay'],
    'https://placehold.co/640x800/171717/FAFAFA/png?text=Hoodie+Taller', 'OUTERWEAR'
  ),
  (
    'cargo-asfalto', 'Cargo Asfalto', 'Pantalón recto de seis bolsillos.',
    '{"gramaje_g_m2": 300, "composicion": "98% algodón, 2% elastano", "fit": "recto"}',
    199000, 'STOCK', 'AVAILABLE',
    array['https://placehold.co/800x1000/171717/FAFAFA/png?text=Cargo+Asfalto+On-model',
          'https://placehold.co/800x1000/262626/FAFAFA/png?text=Cargo+Asfalto+Flat-lay'],
    'https://placehold.co/640x800/171717/FAFAFA/png?text=Cargo+Asfalto', 'LOWER_BODY'
  ),
  (
    'chaqueta-turno', 'Chaqueta Turno', 'Chaqueta utilitaria de drop limitado.',
    '{"gramaje_g_m2": 320, "composicion": "100% algodón", "fit": "relajado"}',
    289000, 'DROP', 'AVAILABLE',
    array['https://placehold.co/800x1000/171717/FAFAFA/png?text=Chaqueta+Turno+On-model',
          'https://placehold.co/800x1000/262626/FAFAFA/png?text=Chaqueta+Turno+Flat-lay'],
    'https://placehold.co/640x800/171717/FAFAFA/png?text=Chaqueta+Turno', 'OUTERWEAR'
  ),
  (
    'tee-medianoche', 'Tee Medianoche', 'Referencia agotada del drop anterior.',
    '{"gramaje_g_m2": 220, "composicion": "100% algodón", "fit": "oversize"}',
    99000, 'DROP', 'SOLD_OUT',
    array['https://placehold.co/800x1000/171717/FAFAFA/png?text=Tee+Medianoche+On-model',
          'https://placehold.co/800x1000/262626/FAFAFA/png?text=Tee+Medianoche+Flat-lay'],
    'https://placehold.co/640x800/171717/FAFAFA/png?text=Tee+Medianoche', 'UPPER_BODY'
  ),
  (
    'tee-dotacion', 'Tee Dotación', 'Camiseta por encargo para equipos y dotaciones.',
    '{"fit": "por definir"}',
    0, 'CUSTOM', 'AVAILABLE',
    array['https://placehold.co/800x1000/171717/FAFAFA/png?text=Tee+Dotacion'],
    null, 'UPPER_BODY'
  )
on conflict (slug) do nothing;

insert into public.product_variants (product_id, size, stock_quantity)
select p.id, sample.size::public.garment_size, sample.stock_quantity
from (values
  ('tee-concreto', 'S', 4), ('tee-concreto', 'M', 9), ('tee-concreto', 'L', 7),
  ('hoodie-taller', 'M', 8), ('hoodie-taller', 'L', 6), ('hoodie-taller', 'XL', 4),
  ('cargo-asfalto', 'S', 5), ('cargo-asfalto', 'M', 3), ('cargo-asfalto', 'L', 2),
  ('chaqueta-turno', 'M', 1), ('chaqueta-turno', 'L', 1),
  ('tee-medianoche', 'M', 0), ('tee-medianoche', 'L', 0)
) as sample(slug, size, stock_quantity)
join public.products p on p.slug = sample.slug
on conflict (product_id, size) do nothing;

commit;

# CREMA-CREW-WEB

Fundación de la tienda de ropa urbana CREMA CREW. La ruta inicial carga el tema de la marca. La tienda, el probador y el panel pertenecen a las siguientes fases.

## Desarrollo local

Usa Node.js 20.9 o posterior.

```bash
npm ci
npm run dev
```

Abre http://localhost:3000. El acento se configura con `--primary` y `--primary-foreground` en `app/globals.css`.

```text
app/
  globals.css
  layout.tsx
  page.tsx
lib/
  utils.ts
supabase/
  schema.sql
  seed.sql
types/
  database.ts
components.json
package.json
```

## Base de datos de desarrollo

1. En el editor SQL de un proyecto Supabase de desarrollo, ejecuta `supabase/schema.sql` una vez con el rol propietario. El script requiere Supabase Auth y Supabase Cron con soporte para intervalos en segundos.
2. Ejecuta `supabase/seed.sql` para cargar cuatro referencias comprables con stock, una agotada y una de cotización. Los precios del catálogo de ejemplo están en COP y las imágenes son marcadores de posición.
3. Comprueba las cuatro referencias del selector con `select * from public.tryon_available_products;` y verifica el trabajo `crema-release-expired-reservations` en Cron.

El navegador puede leer el catálogo, sus variantes y la vista del probador. Los datos de clientes y las cuotas quedan fuera del acceso público. Las operaciones de reserva, pago, liberación y consumo de cuota se ejecutan con credenciales de servidor. En el probador, los cambios de `products` y `product_variants` permiten actualizar la vista mediante Supabase Realtime.

- `reserve_order` recibe un UUID de pedido y líneas con `variant_id` y `quantity`. Calcula el total en la base de datos, reserva durante diez minutos y aplica el límite por referencia del drop. Reutiliza el mismo UUID al reintentar la misma solicitud.
- `confirm_order_payment` debe llamarse tras verificar el pago. Devuelve `PAID` si la reserva sigue vigente. Si el plazo expiró devuelve `CANCELLED` y libera el inventario. Cron también libera las reservas vencidas, con una comprobación cada segundo.
- `consume_tryon_attempt` comprueba el stock de la talla antes de registrar un intento. El servidor debe pasar un ID de Auth verificado o el UUID de una sesión anónima emitido y firmado por el servidor. La cuota autenticada se reinicia a medianoche en Colombia.
- El formulario de cotización enviará sus datos al servidor, que puede insertar en `custom_requests`. Las solicitudes de cotización quedan fuera del carrito.

## Ramas

`main` es la rama principal. Crea cada rama `feature/*` desde `develop` e integra los cambios en `develop` con un merge. Los commits de implementación se hacen en la rama de la funcionalidad.

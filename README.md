# CREMA-CREW-WEB

Beta comercial de CREMA ®. Incluye vitrina de drops, probador sobre foto, cotizaciones, carrito con reserva y panel de inventario.

## Desarrollo local

Usa Node.js 20.9 o posterior.

```bash
npm ci
npm run dev
```

Abre http://localhost:3000. La beta no requiere credenciales. Si quieres que WhatsApp abra un chat directo, copia `.env.example` a `.env.local` y configura `NEXT_PUBLIC_WHATSAPP_NUMBER` con el número comercial en formato internacional. Sin ese valor, WhatsApp permite elegir el contacto.

## Demostración

1. En la tienda, abre un detalle, revisa la guía de tallas y elige **Probar en mí** desde una tarjeta disponible.
2. En el probador, usa la foto de modelo y pulsa **Aplicar prenda**. Ajusta tamaño, posición, rotación y opacidad. Elige talla y agrega al carrito.
3. Reserva el carrito, elige destino y simula un pago. La compra descuenta unidades del inventario local.
4. Guarda una solicitud en **Custom & Dotaciones**. En **Demo Admin**, revisa la solicitud, ajusta inventario o cambia un producto a **SOLD OUT** para retirarlo del probador.

El catálogo y los recursos gráficos se conectan desde `data/mockCatalog.ts`. El inventario, las reservas, el carrito y las solicitudes se guardan en `localStorage`. Los intentos se guardan en `sessionStorage`. La foto se procesa en el navegador y permanece en memoria durante el uso del probador. El checkout, las tarifas de envío y el precio del jersey agotado son de demostración.

## Despliegue

El proyecto usa el preset estándar **Next.js** en Vercel. Importa la rama de integración y ejecuta el build con `npm run build`. La variable de WhatsApp es opcional. El panel es una demo local de inventario y no usa autenticación.

```text
app/
  admin/
  custom/
  probador/
  page.tsx
components/
data/
  mockCatalog.ts
lib/
  tryon/
public/
  catalog/
  media/
store/
  useStore.ts
supabase/
  schema.sql
  seed.sql
types/
  database.ts
components.json
package.json
```

## Base de datos para la integración con Supabase

La beta usa el inventario de demostración. Estos scripts preparan el esquema para la integración posterior.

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

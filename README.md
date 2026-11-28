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
2. En el probador, usa la foto de modelo. La prenda se acopla automáticamente. Si quieres retocar el resultado, arrástrala en el lienzo o ajusta tamaño, posición, rotación y opacidad. Elige talla y agrega al carrito.
3. Reserva el carrito, elige destino y simula un pago. La compra descuenta unidades del inventario local.
4. Guarda una solicitud en **Custom & Dotaciones**. En **Demo Admin**, revisa la solicitud, ajusta inventario o cambia un producto a **SOLD OUT** para retirarlo del probador.

El catálogo y los recursos gráficos se conectan desde `data/mockCatalog.ts`. El inventario, las reservas, el carrito y las solicitudes se guardan en `localStorage`. El checkout, las tarifas de envío y el stock y precio de los productos con fotos de prueba son de demostración.

## Probar el acople con IA

Abre `/probador` y selecciona una prenda con stock. Toma una foto con **Cámara**, sube un JPG, PNG o WebP de hasta 10 MB desde **Galería** o usa la foto de modelo. La cámara del navegador funciona en localhost o HTTPS con permiso del usuario. Pulsa **Probar con IA** para ver la comparación Antes/Después y elige una talla para agregar la prenda al carrito.

| Categoría | Cómo probarla |
|---|---|
| `HEADWEAR` | Prueba CREMA Street con una foto que muestre la frente, los ojos y la barbilla. Para gorras, el perfil `cap` sube el anclaje hacia la frente. |
| `UPPER_BODY` | Prueba Icon Bootleg o CREMA Multi-Panel con ambos hombros y la cadera visibles. El mismo flujo admite jerseys con stock. |
| `OUTERWEAR` | Prueba Two-Tone Workwear con el torso y los brazos a la vista. |
| `LOWER_BODY` | Prueba Jeans Denim Recto con una foto donde se vean las caderas y los tobillos. |
| `ACCESSORY` | Para añadir un accesorio, usa `neck` para anclar al cuello o `waist` para anclar a la cadera. |

En `/probador/conjunto`, elige torso y piernas y pulsa **Generar conjunto con IA**. El torso se aplica a la foto base y las piernas al resultado anterior. Si elegiste un accesorio de cabeza, se ajusta localmente cuando hay una detección facial fiable.

Las miniaturas muestran las prendas seleccionadas en ambos modos, incluso antes de cargar una foto. Si la IA está fuera de servicio y se detecta la postura, el lienzo muestra una aproximación local.

El ajuste local de cabeza utiliza los puntos faciales para colocar la gorra o la balaclava y mantener los ojos visibles. [Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Web)

## Despliegue

### Generación con Hugging Face

1. Crea un token de lectura en la cuenta de Hugging Face y guárdalo como `HF_TOKEN` en `.env.local`. [Tokens de Hugging Face](https://huggingface.co/settings/tokens)
2. Conserva `TRYON_SESSION_SECRET` y `TRYON_ADMIN_KEY` si ya están definidos. Para una configuración nueva, usa dos secretos distintos en ese archivo.
3. Reinicia Next.js. Abre `/probador`, selecciona **Hoodie Rosas Azul**, carga la foto de prueba y pulsa **Probar con IA**.

El Space oficial de FASHN VTON v1.5 procesa torso y piernas. Tras un fallo o 35 segundos de espera, se intenta Leffa. IDM-VTON es el último respaldo para torso. [FASHN VTON v1.5](https://huggingface.co/spaces/fashn-ai/fashn-vton-1.5)

Al pulsar el botón de generación se envían los archivos de imagen a Hugging Face. IDM-VTON recibe también la descripción de la prenda. La API devuelve un PNG en base64 junto con `isSimulated: false` y `engineUsed`. Cada resultado completo cuenta como una generación. Cliente tiene cinco por sesión de navegador. Admin entra en `/admin/acceso-probador` y genera sin tope de la aplicación. La sesión usa una cookie firmada y el contador vive en el directorio temporal del servidor. Para varias instancias se necesita un contador compartido.

Los Spaces ZeroGPU comparten el saldo de cómputo del token. Revisa las licencias de los modelos antes de desplegar el probador. [Cuotas de ZeroGPU](https://huggingface.co/docs/hub/en/spaces-zerogpu) · [IDM-VTON](https://huggingface.co/yisol/IDM-VTON#license) · [Leffa](https://huggingface.co/franciszzj/Leffa)

### Vercel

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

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

El catálogo y los recursos gráficos se conectan desde `data/mockCatalog.ts`. El inventario, las reservas, el carrito y las solicitudes se guardan en `localStorage`. El ajuste rápido procesa la foto en el navegador. El checkout, las tarifas de envío y el precio del jersey agotado son de demostración.

## Probar el acople con IA

Abre `/probador` y selecciona una prenda con stock. Usa la foto de modelo o una foto JPG, PNG o WebP de hasta 10 MB. En la primera prueba, el navegador descarga el motor WebAssembly y el modelo correspondiente. La foto se procesa en el dispositivo y queda en memoria.

| Categoría | Cómo probarla |
|---|---|
| `HEADWEAR` | Prueba CREMA Street con una foto que muestre la frente, los ojos y la barbilla. Para gorras, el perfil `cap` sube el anclaje hacia la frente. |
| `UPPER_BODY` | Prueba Icon Bootleg o CREMA Multi-Panel con ambos hombros y la cadera visibles. El mismo flujo admite jerseys con stock. |
| `OUTERWEAR` | Prueba Two-Tone Workwear con el torso y los brazos a la vista. |
| `LOWER_BODY` | Para añadir pantalones o shorts, usa el perfil `pants` o `shorts`. Prueba con una foto donde se vean las caderas y los tobillos o las rodillas, respectivamente. |
| `ACCESSORY` | Para añadir un accesorio, usa `neck` para anclar al cuello o `waist` para anclar a la cadera. |

El catálogo actual permite probar cabeza, torso y abrigo directamente. Para probar inferiores o accesorios de cuello y cintura en desarrollo, añade una referencia con stock, una capa frontal transparente y el campo `fit` correspondiente en `data/mockCatalog.ts`. Cuando el encuadre de la capa difiera del perfil base, usa `fit.artwork` para calibrar el anclaje y las proporciones de referencia de la imagen.

El ajuste rápido y **Re-acoplar con IA** se pueden usar sin gastar pruebas. El servidor registra cada solicitud de generación que acepta. Para comprobar el ajuste manual, usa una imagen sin persona o bloquea la descarga del modelo.

El servicio `services/bodyFitAI.ts` separa la detección, las reglas por prenda y el resultado que recibe el estudio. El canvas usa los puntos detectados para componer una capa 2D con perspectiva aproximada, transparencias y sombra. El resultado depende del ángulo de la foto y de la silueta de la imagen de la prenda. [Face Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Web) · [Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Web)

## Despliegue

### Generación gratuita con Hugging Face

Configura `HF_TOKEN`, `TRYON_SESSION_SECRET` y `TRYON_ADMIN_KEY` en `.env.local` y reinicia Next.js. Selecciona una prenda con stock, usa una foto y pulsa **Generar vista** o activa **Generación automática al cambiar prenda**. El servidor inspecciona y prueba Nymbo IDM‑VTON, OOTDiffusion, CatVTON, IDM‑VTON y Leffa. Si están dormidos, llenos o fuera de línea, la interfaz conserva automáticamente el ajuste rápido local. Cabeza y accesorios usan el acople facial local; los motores corporales se reservan para torso y piernas.

El cliente tiene cinco solicitudes por sesión de navegador. En `/admin/acceso-probador`, el administrador inicia sesión con `TRYON_ADMIN_KEY` y genera sin tope en CREMA. La sesión usa una cookie firmada y los intentos se registran en el directorio temporal del servidor para esta beta de una instancia. Un despliegue distribuido requiere un contador compartido.

Las cuatro fotos de CREMA están en el catálogo con precios e inventario de demostración. La gorra se ajusta al rostro con MediaPipe. Confirma precios y cantidades en el catálogo antes de usar el checkout para ventas.

### Conjuntos e inventario

1. Abre `/probador/conjunto` y toma una foto de cuerpo completo, súbela desde la galería o usa el modelo de prueba.
2. Elige cabeza, torso y piernas. **Generar conjunto con IA** procesa primero el torso y después las piernas sobre el resultado anterior. La cabeza se vuelve a detectar sobre la imagen vestida para acoplar la gorra o balaclava. El comparador muestra la foto antes y después.
3. Guarda las combinaciones que te interesen. En `/inventario`, marca varios conjuntos, elige una talla por prenda y agrégalos juntos al carrito. El carrito comprueba el stock y los límites de drop antes de agregar cualquier pieza.

Las miniaturas y los conjuntos se guardan en IndexedDB en este navegador. Si ningún Space responde, la vista combinada vuelve al ajuste local por capas. Para poses cruzadas o prendas ocultas, conviene mantener visible la zona que quieres vestir y retocar la capa correspondiente. Los jeans y su stock son de demostración.

Activos de prueba creados con ImageGen. `public/media/crema-modelo-cuerpo-completo.webp` muestra a un modelo en pose frontal con cabeza, manos y pies visibles. `public/catalog/crema/jeans-denim-recto.webp` muestra jeans índigo de corte recto en vista frontal con fondo transparente.

Al activar la opción, la ruta privada `/api/try-on` lee cada prenda desde `public/`, la convierte en un `File`/`Blob` con MIME real y la sube mediante `@gradio/client`; nunca entrega una URL de localhost. El token nunca llega al navegador. La respuesta sólo se acepta si contiene una imagen válida y se devuelve con `Cache-Control: no-store`; cualquier fallo responde `{ "fallback": true }` y no descuenta una prueba. El servidor registra el resultado de cada Space y el modo Admin muestra el motor que respondió.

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

La leyenda sigue la referencia del diagrama. Violeta para `main`, naranja para la integración y amarillo y cian para las ramas de trabajo. El gráfico del editor puede asignar sus propios colores.

```mermaid
flowchart LR
  M["main"] --> D0["develop"]
  D0 --> F1["feature/room-coleccion"] --> D1["develop · colección"]
  D0 --> D1
  D1 --> F2["feature/room-escena-avatar"] --> D2["develop · habitación"]
  D1 --> D2
  D2 --> F3["feature/crew-stories-alertas"] --> D3["develop · comunidad"]
  D2 --> D3
  classDef principal fill:#873b91,stroke:#bd7cc6,color:#fff
  classDef integracion fill:#e14b26,stroke:#f47b58,color:#160801
  classDef room fill:#facc15,stroke:#d69c08,color:#181006
  classDef crew fill:#69c5d3,stroke:#3d9eab,color:#091419
  class M principal
  class D0,D1,D2,D3 integracion
  class F1,F2 room
  class F3 crew
```

## CREMA ROOM y Crew & Stories

- Abre `/crema-room`, alterna entre Street Studio Boy y CREMA Loft Girl y personaliza el avatar. Selecciona una pieza del perchero para equiparla.
- Muévete con **← / →** y pulsa **E** junto al PC para pedir el aviso de la próxima colección o junto al armario para vestir las prendas desbloqueadas. En móvil puedes usar los botones debajo del cuarto.
- Usa el selector **Simular progreso de compras (Demo)** para ver 0, 3 o 6 piezas sin alterar tu colección.
- Completa una compra simulada desde la tienda para desbloquear su pieza de forma persistente y recibir un aviso. Una segunda compra de la misma referencia conserva la fecha de desbloqueo original.
- En `/crew`, abre las historias, activa el recordatorio del próximo drop y únete a la lista VIP. Las alertas de la beta aparecen en la campana de la tienda. Desde la colección también puedes seguir el stock de una prenda.

La configuración y las alertas se guardan en `crema-crew-room-storage`. El checkout actual es simulado y registra los desbloqueos como parte de la compra. Las notificaciones, el drop Night Shift y la suscripción VIP son demostraciones locales.

Los tipos `Avatar`, `RoomAwards` y `CrewNotice` corresponden a los datos previstos para `user_avatars`, `user_unlocked_items` y `notifications` en Supabase. En la beta, el desbloqueo se registra junto al descuento de inventario y se sincroniza con la habitación al abrir la tienda.

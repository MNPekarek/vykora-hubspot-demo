# Demo de integración con HubSpot: Next.js + TypeScript

Formulario multipaso de pedido de cotización que sincroniza con HubSpot **sin duplicados**, más un **webhook firmado** de HubSpot que avisa de vuelta a la app.

Lo hizo [Vykora](https://vykora.com) como implementación de referencia. Reconstruye y mejora una integración que entregamos en 2025 a un estudio contable de Estados Unidos.

> 🇺🇸 English version: [README.md](README.md). Ahí está el detalle técnico completo, con diagrama y estructura de carpetas.

## Qué resuelve, en una tabla

| Tema | Cómo |
| --- | --- |
| Formulario | Cada paso se valida con Zod y se guarda en `sessionStorage`. A HubSpot se envía **una sola vez, al confirmar**. |
| Contacto | Upsert por **email**: la misma persona siempre es un solo contacto. |
| Negocio (deal) | Uno por envío, aunque haya doble clic o reintentos. El navegador genera un **`submissionId`** que se guarda en una **propiedad única** del negocio. |
| Empresa | Se busca por **dominio** y, si no está, se crea con una clave única de dominio. Los mails de Gmail, Outlook y similares **no crean empresa**. |
| Asociaciones | Contacto ↔ negocio ↔ empresa con asociaciones por defecto; repetirlas no cambia nada. |
| HubSpot → app | Webhook con **firma v3**, ventana anti-replay y **deduplicación por `eventId`**. |
| Abuso | **Cloudflare Turnstile** validado en el servidor y **rate limit por IP** (hash con sal; los reintentos cuentan una vez). Los bots no llegan a HubSpot. |
| Resiliencia | Cliente tipado con reintentos y backoff para `429`, `423` y `5xx`, respetando `Retry-After`. |

## Las decisiones clave (para contarlas en una entrevista)

1. **¿Por qué búsqueda Y propiedad única en el negocio?**
   - Si usara solo upsert, un reintento pisaría la etapa: un negocio que ventas ya pasó a "Contract sent" volvería a la primera etapa.
   - Si usara solo búsqueda, el índice de búsqueda de HubSpot es eventualmente consistente: unos segundos después de crear el negocio todavía puede no encontrarlo, y dos requests simultáneos crearían dos.
   - Con la propiedad única, es HubSpot el que impide el duplicado. Cada mecanismo cubre la falla del otro.
2. **¿Por qué la API no deduplica empresas?** Porque la deduplicación por dominio es una función de la interfaz y del ajuste de autoasociación, no de la API. Por eso se busca por `domain` para reutilizar lo que creó ventas o el propio HubSpot, y si no aparece se hace upsert por una clave única propia, que evita la carrera entre envíos simultáneos.
3. **¿Por qué los reintentos son seguros?** Porque todas las escrituras son idempotentes. Sin eso, reintentar ante un `429` es justamente lo que genera duplicados.
4. **Webhook:**
   - Se firma el **body crudo**, porque re-serializar el JSON puede cambiar bytes y romper el hash.
   - La comparación se hace en tiempo constante.
   - Se rechazan timestamps de más de 5 minutos.
   - HubSpot entrega **al menos una vez**, así que `event_id` es la clave primaria y los repetidos se ignoran.
5. **Supabase es solo un registro de auditoría.** Tiene RLS activado y ninguna política: la clave pública no puede hacer nada. Guarda el nombre de pila y el **dominio** del mail, nada más.
6. **Cliente propio en vez del SDK.** Son cinco operaciones. Con unas 150 líneas de `fetch` tipado, cada path, body y reintento queda a la vista.

## Cómo correrlo

```bash
npm install
cp .env.example .env.local   # completar el token y el client secret de HubSpot
npm run hubspot:setup        # crea las propiedades únicas (se puede repetir)
npm run dev
npm test
```

El webhook se configura en la app de HubSpot: suscripción a **cambios de propiedad de negocio → `dealstage`**, apuntando a `https://<host-público>/api/hubspot/webhook`. En local hace falta un túnel (`cloudflared tunnel --url http://localhost:3000`).

Para desplegar en Vercel, alcanza con importar el repo y cargar las mismas variables de entorno.

---

Hecho en Argentina por [Vykora](https://vykora.com): desarrollo web e integraciones con HubSpot para empresas.

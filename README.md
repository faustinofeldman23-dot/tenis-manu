# 🎾 Saque — turnos, partidos y ranking para clubes de tenis

App web (funciona en celular y compu) para que un club de tenis o pádel deje de manejar turnos por WhatsApp y planillas.

## Qué hace

| Sección | Para el jugador | Para el club |
|---|---|---|
| **Turnos** | Ve las canchas libres de los próximos 14 días y reserva en 2 toques. Puede sacar un **turno fijo** semanal (4, 8 o 12 semanas) y compartirlo por WhatsApp. | Grilla por cancha y hora, tarifa normal y de hora pico, estado de pago de cada turno. |
| **Partidos** | Publica "busco partido" (single o dobles) filtrado por nivel. Cuando se llena, reserva la cancha directo. Recibe **rivales sugeridos** de su nivel que hace rato no enfrenta. | Más partidos significa más canchas alquiladas. |
| **Ranking** | Ranking **ELO** automático (ganarle a uno mejor suma más), categorías de Primera a Quinta, racha, historial, gráfico de evolución y mano a mano. | Genera comunidad y hace que la gente vuelva. |
| **Club** | — | Cobrado hoy y en el mes, ocupación con tendencia, **cobros pendientes** con botón "Cobrar", ingresos de 14 días, **mapa de calor** de horarios, mejores clientes, gestión de canchas y precios, exportación a CSV. |

## App publicada

**https://saque-club.vercel.app**

1. Cada persona crea su cuenta con email y contraseña.
2. Quien administra un club lo crea ("Crear un club") y arranca con 2 canchas que puede editar.
3. En **Club → Invitá a los socios** copia el link (o el código de 6 letras) y lo manda por WhatsApp.
4. Quien abre el link crea su cuenta, entra directo a ese club y arma su perfil de jugador.
5. Cada club ve solo sus propios datos. Una persona puede estar en varios clubes ("Cambiar de club").

## Cómo correrla

```bash
npm install
npm run dev                 # usa Supabase (archivo .env.production / .env)
npx vite --mode demo        # demo con datos de ejemplo, sin cuentas
npm run build               # genera /dist (Vercel compila esto solo)
```

### Dónde se guardan los datos (`VITE_BACKEND`)

| Modo | Para qué |
|---|---|
| `supabase` | Producción: cuentas con email, Postgres, tiempo real, un club por grupo de socios con seguridad por fila (RLS). |
| `local` (por defecto) | Demo con datos de ejemplo en el navegador. |
| `artifact` | Base compartida dentro de un link de claude.ai. |

### Base de datos (Supabase, proyecto `saque`)

Tablas `clubs`, `club_members`, `courts`, `players`, `bookings`, `matches` y `open_matches`. Cada socio
puede ver y editar todo lo de los clubes a los que pertenece y nada de los demás. Las funciones
`create_club`, `join_club` y `club_preview` crean clubes y suman socios por código.

## Modelo de negocio

- **Suscripción por club:** USD 25–60/mes según la cantidad de canchas. Con 30 clubes son unos USD 1.000/mes recurrentes.
- **Comisión opcional** por reserva pagada online (Mercado Pago).
- **Premium para jugadores** (USD 2–3/mes): estadísticas avanzadas, prioridad para turnos fijos y torneos.
- **Torneos:** cobro de inscripción, con un % para la plataforma.

## Próximos pasos para producción

1. ~~Backend y login~~ ✅ Listo con Supabase.
2. **Pagos:** Mercado Pago Checkout Pro para pagar la seña al reservar.
3. **Recordatorios por WhatsApp** 2 horas antes del turno (API de WhatsApp Business).
4. ~~Multi-club~~ ✅ Listo: cada club con su link de invitación.
5. **Torneos:** cuadros automáticos que usan el ranking para armar los cabezas de serie.

## Stack

React 19 + TypeScript + Vite. Sin dependencias extra: CSS propio con modo oscuro automático.

```
src/
  types.ts        modelo de datos
  lib.ts          fechas, precios, ELO, categorías
  seed.ts         datos de demo
  store.tsx       estado + persistencia
  ui.tsx          modal, toasts, avatar, sparkline
  views/          Turnos, Partidos, Ranking, Club
```

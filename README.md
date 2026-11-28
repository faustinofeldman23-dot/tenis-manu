# 🎾 Saque — turnos, partidos y ranking para clubes de tenis

App web (funciona en celular y compu) para que un club de tenis o pádel deje de manejar turnos por WhatsApp y planillas.

## Qué hace

| Sección | Para qué sirve |
|---|---|
| **Hoy** | Resumen del administrador: agenda del día con cobro de turnos, cuotas adeudadas, torneos activos, avisos y accesos rápidos. |
| **Reservas** | Estado de cada cancha en este momento (libre, reservada y por quién, cerrada) y grilla de reservas por día. Clases y cierre de canchas por lluvia o mantenimiento. |
| **Torneos** | Inscripción (los socios se anotan solos), cobro de inscripción, sorteo del cuadro de eliminación directa, carga de resultados y campeón. |
| **Socios** | Cuota mensual, quién pagó y quién debe, cobro por medio de pago, recordatorio por WhatsApp, socios y jugadores externos. |
| **Caja** | Turnos, cuotas e inscripciones se suman solos; gastos y otros ingresos por categoría; resultado del mes y tendencia de 6 meses. |
| **Club** | Canchas, horarios, WhatsApp del club, link de invitación y administradores. |
| **Mi club** (socios) | Avisos, estado de la cuota y próximas reservas. |

Los socios solo ven Reservas, Torneos y Mi club. La caja, las cuotas de los demás y la configuración son solo para administradores (lo controla la base de datos con RLS).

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

Tablas `clubs`, `club_members`, `courts`, `players`, `bookings`, `fees`, `cash`, `notices` y `tournaments`. Cada socio
puede ver y editar todo lo de los clubes a los que pertenece y nada de los demás. Las funciones
`create_club`, `join_club`, `club_preview` y `join_tournament` crean clubes, suman socios por código e inscriben a torneos.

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

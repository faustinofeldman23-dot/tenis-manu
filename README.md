# 🎾 Saque — turnos, partidos y ranking para clubes de tenis

App web (funciona en celular y compu) para que un club de tenis o pádel deje de manejar turnos por WhatsApp y planillas.

## Qué hace

| Sección | Para el jugador | Para el club |
|---|---|---|
| **Turnos** | Ve las canchas libres de los próximos 14 días y reserva en 2 toques. Puede sacar un **turno fijo** semanal (4, 8 o 12 semanas) y compartirlo por WhatsApp. | Grilla por cancha y hora, tarifa normal y de hora pico, estado de pago de cada turno. |
| **Partidos** | Publica "busco partido" (single o dobles) filtrado por nivel. Cuando se llena, reserva la cancha directo. Recibe **rivales sugeridos** de su nivel que hace rato no enfrenta. | Más partidos significa más canchas alquiladas. |
| **Ranking** | Ranking **ELO** automático (ganarle a uno mejor suma más), categorías de Primera a Quinta, racha, historial, gráfico de evolución y mano a mano. | Genera comunidad y hace que la gente vuelva. |
| **Club** | — | Cobrado hoy y en el mes, ocupación con tendencia, **cobros pendientes** con botón "Cobrar", ingresos de 14 días, **mapa de calor** de horarios, mejores clientes, gestión de canchas y precios, exportación a CSV. |

## Cómo correrla

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # genera /dist para subir a Vercel, Netlify, etc.
```

Trae datos de demo (un club con 4 canchas y 14 jugadores). Se guardan en el navegador y se restauran desde **Club → Restaurar datos de demo**. Desde la barra lateral podés "jugar como" cualquier jugador para probar la app.

## Modelo de negocio

- **Suscripción por club:** USD 25–60/mes según la cantidad de canchas. Con 30 clubes son unos USD 1.000/mes recurrentes.
- **Comisión opcional** por reserva pagada online (Mercado Pago).
- **Premium para jugadores** (USD 2–3/mes): estadísticas avanzadas, prioridad para turnos fijos y torneos.
- **Torneos:** cobro de inscripción, con un % para la plataforma.

## Próximos pasos para producción

1. **Backend y login:** pasar el `store` a Supabase (Postgres + auth por teléfono). Toda la lógica ya está aislada en `src/store.tsx` y `src/lib.ts`.
2. **Pagos:** Mercado Pago Checkout Pro para pagar la seña al reservar.
3. **Recordatorios por WhatsApp** 2 horas antes del turno (API de WhatsApp Business).
4. **Multi-club:** cada club con su link `saque.app/club-manu`.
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

# Planeta en vivo

Globo 3D en tiempo real: sismos, incendios, tormentas, volcanes, aviones, barcos, satélites, la Estación Espacial, noticias y ciudades.

- `index.html`, `style.css`, `app.js`, `data.js`: la página (sin paso de build).
- `api/flights.js`, `api/ships.js`, `api/sats.js`, `api/news.js`: funciones de Vercel que juntan los datos.
  Tienen caché en el CDN con `stale-while-revalidate`, así los datos se renuevan solos en segundo plano.

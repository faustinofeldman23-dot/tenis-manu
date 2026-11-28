# 🐾 Ladrones de Mascotas

Juego de Roblox del estilo de los más jugados ahora: los de juntar cosas raras en tu base, como "Steal an Egg" (el número 1 en noviembre de 2026, con más de 800 mil jugadores al mismo tiempo). La idea es propia.

## Cómo se juega

1. Por la **cinta del medio** pasan mascotas. Los comprás con monedas.
2. Cada mascota que ponés en tu base te da **monedas por segundo**.
3. Podés **robar** mascotas de las bases de otros jugadores. Mantenés apretada la tecla E y lo tenés que llevar hasta **tu** base.
4. Si el dueño te toca mientras lo llevás, **lo recupera**.
5. Pisando el **botón rojo** bloqueás tu base por 45 segundos y nadie te puede robar.
6. Con mucha plata podés **renacer**: empezás de cero, pero ganás +50% para siempre y más lugares en la base.
7. Cada 10 minutos hay una **Lluvia de Suerte** en la que salen mascotas raras mucho más seguido.
8. Cuando volvés al juego, cobrás lo que **ganaste mientras no estabas**.

Hay 12 mascotas en 6 rarezas, y cada una se arma en 3D con cara, orejas, patas y cola:

| Rareza | Mascotas |
|---|---|
| Común | Pollito Ninja 🕶️, Gatito Tostada |
| Raro | Perro Salchicha, Conejo Turbo |
| Épico | Capibara Zen, Pingüino DJ 🎧 |
| Legendario | Panda Gamer 🎧, Zorro de Fuego 🔥 |
| Mítico | Unicornio Galáctico 🦄, Dragón Bebé 🐉 |
| SECRETO | Gato Fantasma 👻, Rey Capibara 👑 |

Para agregar mascotas nuevas, copiá una línea en `Config.lua` y cambiale el nombre, los colores y la forma.

## Cómo armarlo en Roblox Studio (unos 10 minutos)

1. Instalá **Roblox Studio** (create.roblox.com) y abrí un proyecto nuevo con la plantilla **Baseplate**.
2. Abrí las ventanas **Explorer** y **Properties** desde la pestaña **View** (Vista).
3. **Config**: en el Explorer, clic derecho en `ReplicatedStorage` → *Insert Object* → **ModuleScript**. Cambiale el nombre a `Config` (tiene que ser exacto) y pegá adentro todo el contenido de `Config.lua`.
4. **Servidor**: clic derecho en `ServerScriptService` → *Insert Object* → **Script**. Llamalo `Servidor` y pegá `Servidor.lua`.
5. **Cliente**: abrí `StarterPlayer`, clic derecho en `StarterPlayerScripts` → *Insert Object* → **LocalScript**. Llamalo `Cliente` y pegá `Cliente.lua`.
6. Apretá **Play** (F5). El mapa se arma solo.
7. Para probar los robos: pestaña **Test** → *Clients and Servers* → elegí 2 jugadores → **Start**.

## Publicarlo y que guarde el progreso

1. **File → Publish to Roblox** (Archivo → Publicar en Roblox) y ponele nombre y descripción.
2. **Home → Game Settings** (Inicio → Configuración del juego) → **Security** → activá **Enable Studio Access to API Services**. Sin esto no se guarda el progreso cuando probás en Studio.
3. En **Game Settings → Places** (o desde el Creator Hub) poné **máximo 8 jugadores por servidor**, porque hay 8 bases.
4. Hacé el juego **público** desde el Creator Hub.

## Ganar Robux

Entrá a **create.roblox.com** → tu juego → **Monetización** y creá lo siguiente. Después copiá cada ID en `Config.lua`, en la sección `ROBUX`.

| Qué crear | Tipo | Precio sugerido | Dónde va el ID |
|---|---|---|---|
| x2 Monedas para siempre | Pase (Pass) | 199 R$ | `Config.PaseX2` |
| Boost x2 por 10 minutos | Producto de desarrollador | 49 R$ | `Config.ProductoBoost` |
| Lluvia de Suerte para todo el servidor | Producto de desarrollador | 99 R$ | `Config.ProductoLluvia` |
| Bolsa de monedas | Producto de desarrollador | 29 R$ | `Config.ProductoMonedas` |

El botón **🛒 TIENDA** aparece solo cuando pusiste al menos un ID. Acordate de poner cada pase **a la venta** (*On Sale*).

## Consejos para que juegue mucha gente

- **El ícono y la miniatura son lo más importante.** Ponele colores fuertes, un Rey Capibara enorme con corona y un personaje robando.
- Un nombre con emoji ayuda, por ejemplo: `🐾 Ladrones de Mascotas [NUEVO]`.
- Invertí aunque sean unos pocos Robux en **anuncios patrocinados** dentro de Roblox (Creator Hub → Ads).
- Subí clips cortos a **TikTok o YouTube Shorts** de momentos como "me robaron la Rey Capibara".
- **Actualizalo seguido**, por ejemplo cada semana una mascota nuevo, un evento o una zona nueva, y anotalo en el título: `[ACTUALIZACIÓN 🌋]`.
- Para cambiar precios o agregar mascotas nuevos, editá solo `Config.lua`.

## Ideas para próximas actualizaciones

- Mascotas de evento (Capibara Navideño, Gato Calabaza).
- Mejoras de base: más velocidad o un bloqueo más largo.
- Ranking global con los jugadores que más renacieron.
- Recompensa diaria por entrar varios días seguidos.
- Mascotas que te ayudan a defender la base.

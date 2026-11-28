-- ============================================================
--  LADRONES DE MASCOTAS - Configuración
--  Va en: ReplicatedStorage  (ModuleScript llamado "Config")
--  Acá podés cambiar precios, mascotas e IDs de Robux sin tocar el resto.
-- ============================================================

local Config = {}

Config.NombreJuego = "Ladrones de Mascotas"

-- ------------------------------------------------------------
-- ROBUX: poné acá los IDs que te da Roblox al crear cada cosa
-- (Creator Hub > tu juego > Monetización). 0 = desactivado.
-- ------------------------------------------------------------
Config.PaseX2 = 0             -- Pase "x2 Monedas para siempre"
Config.ProductoBoost = 0      -- Producto "Boost x2 por 10 minutos"
Config.ProductoLluvia = 0     -- Producto "Lluvia de Suerte para todo el servidor"
Config.ProductoMonedas = 0    -- Producto "Bolsa de monedas (30 min de ganancias)"

-- ------------------------------------------------------------
-- Economía
-- ------------------------------------------------------------
Config.MonedasIniciales = 25
Config.LugaresBase = 10            -- lugares en la base al empezar
Config.LugaresPorRenacer = 2       -- lugares extra por cada renacimiento
Config.LugaresMaximos = 20
Config.CostoRenacerBase = 1e6      -- costo del primer renacimiento
Config.CostoRenacerMult = 5        -- cada renacimiento cuesta x5 más
Config.BonusRenacer = 0.5          -- +50% de ganancias por renacimiento
Config.PorcentajeVenta = 0.5       -- vender devuelve el 50% del precio
Config.SegundosBoost = 600         -- duración del boost x2 comprado

-- ------------------------------------------------------------
-- Cinta / robos / bloqueo
-- ------------------------------------------------------------
Config.IntervaloAparicion = 1.6    -- segundos entre mascotas en la cinta
Config.TiempoCinta = 22            -- segundos que tarda en cruzar la cinta
Config.TiempoRobo = 2              -- segundos que hay que mantener para robar
Config.VelocidadCargando = 11      -- velocidad del ladrón cargando (normal 16)
Config.TiempoLimiteRobo = 45       -- si no llega a su base en este tiempo, vuelve
Config.DistanciaAtrapar = 6        -- distancia para que el dueño atrape al ladrón
Config.DuracionBloqueo = 45        -- segundos de base bloqueada
Config.EsperaBloqueo = 30          -- espera extra antes de poder bloquear de nuevo

-- ------------------------------------------------------------
-- Para que vuelvan a jugar
-- ------------------------------------------------------------
Config.OfflineMaxSegundos = 2 * 3600  -- máximo de ganancias offline (2 horas)
Config.OfflinePorcentaje = 0.25       -- 25% de lo que ganarías estando online
Config.LluviaCada = 600               -- Lluvia de Suerte gratis cada 10 minutos
Config.LluviaDuracion = 60
Config.LluviaMult = 5                 -- mascotas Épicos o mejores x5 más seguido

-- ------------------------------------------------------------
-- Rarezas (Nivel sirve para la suerte y los anuncios)
-- ------------------------------------------------------------
Config.Rarezas = {
	Comun      = { Nombre = "Común",      Nivel = 1, Color = Color3.fromRGB(210, 210, 210) },
	Raro       = { Nombre = "Raro",       Nivel = 2, Color = Color3.fromRGB(80, 170, 255) },
	Epico      = { Nombre = "Épico",      Nivel = 3, Color = Color3.fromRGB(180, 90, 255) },
	Legendario = { Nombre = "Legendario", Nivel = 4, Color = Color3.fromRGB(255, 190, 40) },
	Mitico     = { Nombre = "Mítico",     Nivel = 5, Color = Color3.fromRGB(255, 70, 110) },
	Secreto    = { Nombre = "SECRETO",    Nivel = 6, Color = Color3.fromRGB(20, 255, 200) },
}

-- ------------------------------------------------------------
-- MASCOTAS
--   Precio = costo, Ganancia = monedas por segundo,
--   Peso = qué tan seguido aparece (más alto = más común)
--   Forma = "gato", "perro", "oso", "conejo", "pajaro", "unicornio" o "dragon"
--   Color = color principal, Color2 = panza/patas/orejas
--   Extras opcionales: Corona, Lentes, Auriculares, Transparencia, Material
-- ------------------------------------------------------------
local RGB = Color3.fromRGB
Config.Mascotas = {
	{ Id = "pollito",   Nombre = "Pollito Ninja",       Rareza = "Comun",      Precio = 10,    Ganancia = 1,     Peso = 300, Forma = "pajaro",    Color = RGB(255, 225, 60),  Color2 = RGB(255, 240, 150), Lentes = true },
	{ Id = "gatito",    Nombre = "Gatito Tostada",      Rareza = "Comun",      Precio = 50,    Ganancia = 4,     Peso = 200, Forma = "gato",      Color = RGB(240, 150, 60),  Color2 = RGB(255, 225, 180) },
	{ Id = "salchicha", Nombre = "Perro Salchicha",     Rareza = "Raro",       Precio = 250,   Ganancia = 15,    Peso = 120, Forma = "perro",     Color = RGB(150, 90, 50),   Color2 = RGB(90, 50, 25) },
	{ Id = "conejo",    Nombre = "Conejo Turbo",        Rareza = "Raro",       Precio = 1000,  Ganancia = 50,    Peso = 80,  Forma = "conejo",    Color = RGB(250, 250, 255), Color2 = RGB(255, 170, 200) },
	{ Id = "capibara",  Nombre = "Capibara Zen",        Rareza = "Epico",      Precio = 5000,  Ganancia = 200,   Peso = 40,  Forma = "oso",       Color = RGB(165, 115, 70),  Color2 = RGB(120, 80, 45) },
	{ Id = "pinguino",  Nombre = "Pingüino DJ",         Rareza = "Epico",      Precio = 20000, Ganancia = 700,   Peso = 25,  Forma = "pajaro",    Color = RGB(30, 30, 40),    Color2 = RGB(245, 245, 245), Auriculares = true },
	{ Id = "panda",     Nombre = "Panda Gamer",         Rareza = "Legendario", Precio = 1e5,   Ganancia = 3000,  Peso = 10,  Forma = "oso",       Color = RGB(245, 245, 245), Color2 = RGB(25, 25, 30),    Auriculares = true },
	{ Id = "zorro",     Nombre = "Zorro de Fuego",      Rareza = "Legendario", Precio = 5e5,   Ganancia = 12000, Peso = 6,   Forma = "gato",      Color = RGB(255, 90, 20),   Color2 = RGB(255, 220, 60),  Material = Enum.Material.Neon },
	{ Id = "unicornio", Nombre = "Unicornio Galáctico", Rareza = "Mitico",     Precio = 2.5e6, Ganancia = 5e4,   Peso = 2.5, Forma = "unicornio", Color = RGB(255, 170, 230), Color2 = RGB(150, 120, 255) },
	{ Id = "dragon",    Nombre = "Dragón Bebé",         Rareza = "Mitico",     Precio = 1.2e7, Ganancia = 2e5,   Peso = 1.2, Forma = "dragon",    Color = RGB(60, 200, 90),   Color2 = RGB(255, 220, 90) },
	{ Id = "fantasma",  Nombre = "Gato Fantasma",       Rareza = "Secreto",    Precio = 7.5e7, Ganancia = 1e6,   Peso = 0.3, Forma = "gato",      Color = RGB(180, 230, 255), Color2 = RGB(120, 200, 255), Transparencia = 0.45, Material = Enum.Material.Neon },
	{ Id = "reycapi",   Nombre = "Rey Capibara",        Rareza = "Secreto",    Precio = 5e8,   Ganancia = 5e6,   Peso = 0.1, Forma = "oso",       Color = RGB(255, 200, 40),  Color2 = RGB(200, 140, 20),  Corona = true, Lentes = true, Material = Enum.Material.Foil },
}

Config.PorId = {}
for _, def in ipairs(Config.Mascotas) do
	Config.PorId[def.Id] = def
end

-- Formatea números grandes: 1500 -> 1.50K, 2500000 -> 2.50M
local SUFIJOS = { "", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc" }
function Config.Formato(n: number): string
	n = math.floor(n or 0)
	if n < 1000 then
		return tostring(n)
	end
	local i = 1
	local v = n
	while v >= 1000 and i < #SUFIJOS do
		v /= 1000
		i += 1
	end
	if v < 10 then
		return string.format("%.2f%s", v, SUFIJOS[i])
	elseif v < 100 then
		return string.format("%.1f%s", v, SUFIJOS[i])
	end
	return string.format("%d%s", math.floor(v), SUFIJOS[i])
end

function Config.Lugares(renacimientos: number): number
	return math.min(Config.LugaresBase + Config.LugaresPorRenacer * renacimientos, Config.LugaresMaximos)
end

function Config.CostoRenacer(renacimientos: number): number
	return Config.CostoRenacerBase * (Config.CostoRenacerMult ^ renacimientos)
end

return Config

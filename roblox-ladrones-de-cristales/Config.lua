-- ============================================================
--  LADRONES DE CRISTALES - Configuración
--  Va en: ReplicatedStorage  (ModuleScript llamado "Config")
--  Acá podés cambiar precios, cristales e IDs de Robux sin tocar el resto.
-- ============================================================

local Config = {}

Config.NombreJuego = "Ladrones de Cristales"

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
Config.IntervaloAparicion = 1.6    -- segundos entre cristales en la cinta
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
Config.LluviaMult = 5                 -- cristales Épicos o mejores x5 más seguido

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
-- Cristales: Precio = costo, Ganancia = monedas por segundo,
-- Peso = qué tan seguido aparece (más alto = más común)
-- ------------------------------------------------------------
Config.Cristales = {
	{ Id = "cuarzo",    Nombre = "Cuarzo",              Rareza = "Comun",      Precio = 10,    Ganancia = 1,     Peso = 300, Color = Color3.fromRGB(235, 235, 245) },
	{ Id = "ambar",     Nombre = "Ámbar",               Rareza = "Comun",      Precio = 50,    Ganancia = 4,     Peso = 200, Color = Color3.fromRGB(255, 160, 40) },
	{ Id = "amatista",  Nombre = "Amatista",            Rareza = "Raro",       Precio = 250,   Ganancia = 15,    Peso = 120, Color = Color3.fromRGB(160, 90, 220) },
	{ Id = "esmeralda", Nombre = "Esmeralda",           Rareza = "Raro",       Precio = 1000,  Ganancia = 50,    Peso = 80,  Color = Color3.fromRGB(40, 210, 110) },
	{ Id = "zafiro",    Nombre = "Zafiro",              Rareza = "Epico",      Precio = 5000,  Ganancia = 200,   Peso = 40,  Color = Color3.fromRGB(40, 90, 255) },
	{ Id = "rubi",      Nombre = "Rubí",                Rareza = "Epico",      Precio = 20000, Ganancia = 700,   Peso = 25,  Color = Color3.fromRGB(230, 20, 50) },
	{ Id = "opalo",     Nombre = "Ópalo de Fuego",      Rareza = "Legendario", Precio = 1e5,   Ganancia = 3000,  Peso = 10,  Color = Color3.fromRGB(255, 110, 30) },
	{ Id = "diamante",  Nombre = "Diamante",            Rareza = "Legendario", Precio = 5e5,   Ganancia = 12000, Peso = 6,   Color = Color3.fromRGB(180, 245, 255) },
	{ Id = "estelar",   Nombre = "Cristal Estelar",     Rareza = "Mitico",     Precio = 2.5e6, Ganancia = 5e4,   Peso = 2.5, Color = Color3.fromRGB(255, 240, 120) },
	{ Id = "cosmico",   Nombre = "Gema Cósmica",        Rareza = "Mitico",     Precio = 1.2e7, Ganancia = 2e5,   Peso = 1.2, Color = Color3.fromRGB(255, 60, 200) },
	{ Id = "vacio",     Nombre = "Fragmento del Vacío", Rareza = "Secreto",    Precio = 7.5e7, Ganancia = 1e6,   Peso = 0.3, Color = Color3.fromRGB(30, 10, 60) },
	{ Id = "corazon",   Nombre = "Corazón del Rey",     Rareza = "Secreto",    Precio = 5e8,   Ganancia = 5e6,   Peso = 0.1, Color = Color3.fromRGB(255, 215, 0) },
}

Config.PorId = {}
for _, def in ipairs(Config.Cristales) do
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

-- ============================================================
--  LADRONES DE MASCOTAS - Servidor
--  Va en: ServerScriptService  (Script llamado "Servidor")
--  Construye el mapa solo, maneja la cinta, las compras, los robos,
--  el guardado de datos y los pagos con Robux.
-- ============================================================

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local DataStoreService = game:GetService("DataStoreService")
local MarketplaceService = game:GetService("MarketplaceService")
local TweenService = game:GetService("TweenService")
local CollectionService = game:GetService("CollectionService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))

-- ------------------------------------------------------------
-- Eventos para hablar con los jugadores
-- ------------------------------------------------------------
local carpetaEventos = Instance.new("Folder")
carpetaEventos.Name = "Eventos"
carpetaEventos.Parent = ReplicatedStorage

local function crearEvento(nombre: string): RemoteEvent
	local e = Instance.new("RemoteEvent")
	e.Name = nombre
	e.Parent = carpetaEventos
	return e
end

local EventoAviso = crearEvento("Aviso")       -- mensaje para un jugador
local EventoEstado = crearEvento("Estado")     -- monedas, ganancias, etc.
local EventoRenacer = crearEvento("Renacer")   -- el jugador pide renacer
local EventoAnuncio = crearEvento("Anuncio")   -- mensaje grande para todos

-- ------------------------------------------------------------
-- Guardado de datos
-- ------------------------------------------------------------
local almacen = nil
pcall(function()
	almacen = DataStoreService:GetDataStore("LadronesDeMascotas_v1")
end)

-- ------------------------------------------------------------
-- Estado del juego
-- ------------------------------------------------------------
local Datos = {}            -- [jugador] = datos del jugador
local Bases = {}            -- lista de bases
local lluviaHasta = 0       -- hasta cuándo dura la Lluvia de Suerte

local function ahora(): number
	return os.clock()
end

local function avisar(jugador: Player, texto: string, importante: boolean?)
	EventoAviso:FireClient(jugador, texto, importante == true)
end

local function anunciar(texto: string, color: Color3?)
	EventoAnuncio:FireAllClients(texto, color)
end

-- ------------------------------------------------------------
-- Construcción del mapa
-- ------------------------------------------------------------
local Mapa = Instance.new("Folder")
Mapa.Name = "Mapa"
Mapa.Parent = workspace

local function crearParte(props, padre: Instance?): Part
	local p = Instance.new("Part")
	p.Anchored = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	for k, v in pairs(props) do
		p[k] = v
	end
	p.Parent = padre or Mapa
	return p
end

local function crearCartel(adornee: BasePart, texto: string, tamano: UDim2, alto: number, color: Color3?, distancia: number?)
	local bb = Instance.new("BillboardGui")
	bb.Size = tamano
	bb.StudsOffset = Vector3.new(0, alto, 0)
	bb.AlwaysOnTop = false
	bb.MaxDistance = distancia or 80
	bb.LightInfluence = 0
	bb.Adornee = adornee
	local t = Instance.new("TextLabel")
	t.Name = "Texto"
	t.Size = UDim2.fromScale(1, 1)
	t.BackgroundTransparency = 1
	t.Font = Enum.Font.FredokaOne
	t.TextScaled = true
	t.RichText = true
	t.Text = texto
	t.TextColor3 = color or Color3.new(1, 1, 1)
	t.TextStrokeTransparency = 0.2
	t.Parent = bb
	bb.Parent = adornee
	return t
end

-- Piso
crearParte({
	Name = "Piso",
	Size = Vector3.new(420, 2, 320),
	Position = Vector3.new(0, -0.9, 0),
	Color = Color3.fromRGB(70, 160, 80),
	Material = Enum.Material.Grass,
})

-- Cinta en el centro (de oeste a este)
local LARGO_CINTA = 300
local ALTO_CINTA = 0.9
crearParte({
	Name = "Cinta",
	Size = Vector3.new(LARGO_CINTA, 0.8, 14),
	Position = Vector3.new(0, 0.5, 0),
	Color = Color3.fromRGB(35, 35, 45),
	Material = Enum.Material.SmoothPlastic,
})
for _, z in ipairs({ -7.5, 7.5 }) do
	crearParte({
		Name = "BordeCinta",
		Size = Vector3.new(LARGO_CINTA, 1.2, 1),
		Position = Vector3.new(0, 0.7, z),
		Color = Color3.fromRGB(0, 200, 255),
		Material = Enum.Material.Neon,
	})
end
for x = -LARGO_CINTA / 2 + 10, LARGO_CINTA / 2 - 10, 20 do
	crearParte({
		Name = "Flecha",
		Size = Vector3.new(4, 0.1, 1),
		Position = Vector3.new(x, ALTO_CINTA + 0.05, 0),
		Color = Color3.fromRGB(255, 255, 255),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
end

-- Bases: 4 de cada lado de la cinta
local ANCHO_BASE = 50
local FONDO_BASE = 40
local BORDE_BASE = 25   -- distancia de la cinta al frente de la base
local XS = { -105, -35, 35, 105 }
local COLORES_BASE = {
	Color3.fromRGB(255, 90, 90), Color3.fromRGB(255, 170, 60), Color3.fromRGB(255, 230, 70), Color3.fromRGB(110, 220, 110),
	Color3.fromRGB(80, 200, 255), Color3.fromRGB(110, 120, 255), Color3.fromRGB(200, 110, 255), Color3.fromRGB(255, 120, 200),
}

for i = 1, 8 do
	local lado = (i <= 4) and 1 or -1
	local cx = XS[(i - 1) % 4 + 1]
	local frente = lado * BORDE_BASE
	local cz = lado * (BORDE_BASE + FONDO_BASE / 2)
	local color = COLORES_BASE[i]

	local carpeta = Instance.new("Folder")
	carpeta.Name = "Base" .. i
	carpeta.Parent = Mapa

	local piso = crearParte({
		Name = "PisoBase",
		Size = Vector3.new(ANCHO_BASE, 1, FONDO_BASE),
		Position = Vector3.new(cx, 0.1, cz),
		Color = color,
		Material = Enum.Material.Slate,
	}, carpeta)
	piso:SetAttribute("BaseIndice", i)

	-- Paredes (fondo y costados)
	local alturaPared = 5
	crearParte({
		Name = "Pared",
		Size = Vector3.new(ANCHO_BASE, alturaPared, 1),
		Position = Vector3.new(cx, alturaPared / 2, lado * (BORDE_BASE + FONDO_BASE)),
		Color = color,
		Transparency = 0.2,
	}, carpeta)
	for _, sx in ipairs({ -1, 1 }) do
		crearParte({
			Name = "Pared",
			Size = Vector3.new(1, alturaPared, FONDO_BASE),
			Position = Vector3.new(cx + sx * ANCHO_BASE / 2, alturaPared / 2, cz),
			Color = color,
			Transparency = 0.2,
		}, carpeta)
	end

	-- Barrera láser (se ve cuando la base está bloqueada)
	local barrera = crearParte({
		Name = "Barrera",
		Size = Vector3.new(ANCHO_BASE, 12, 0.5),
		Position = Vector3.new(cx, 6, frente),
		Color = Color3.fromRGB(255, 40, 40),
		Material = Enum.Material.ForceField,
		Transparency = 1,
		CanCollide = false,
		CanQuery = false,
	}, carpeta)

	-- Cartel con el nombre del dueño
	local poste = crearParte({
		Name = "Cartel",
		Size = Vector3.new(14, 6, 1),
		Position = Vector3.new(cx, 9, lado * (BORDE_BASE + FONDO_BASE)),
		Color = Color3.fromRGB(30, 30, 40),
	}, carpeta)
	local textoCartel = crearCartel(poste, "Base libre", UDim2.fromOffset(300, 80), 4, Color3.new(1, 1, 1), 200)

	-- Botón de bloqueo
	local boton = crearParte({
		Name = "BotonBloqueo",
		Size = Vector3.new(5, 0.6, 5),
		Position = Vector3.new(cx + ANCHO_BASE / 2 - 5, 0.9, frente + lado * 5),
		Color = Color3.fromRGB(255, 60, 60),
		Material = Enum.Material.Neon,
	}, carpeta)
	local textoBoton = crearCartel(boton, "Pisá para BLOQUEAR", UDim2.fromOffset(200, 50), 3, Color3.fromRGB(255, 220, 220), 60)

	-- Pedestales: 5 columnas x 4 filas
	local pedestales = {}
	for fila = 0, 3 do
		for col = -2, 2 do
			local p = crearParte({
				Name = "Pedestal",
				Size = Vector3.new(5, 1.5, 5),
				Position = Vector3.new(cx + col * 9, 1.35, lado * (BORDE_BASE + 9 + fila * 8)),
				Color = Color3.fromRGB(240, 240, 240),
				Material = Enum.Material.Marble,
			}, carpeta)
			table.insert(pedestales, { Parte = p, Visual = nil })
		end
	end

	Bases[i] = {
		Indice = i,
		Dueno = nil,
		Carpeta = carpeta,
		Piso = piso,
		Lado = lado,
		Centro = Vector3.new(cx, 0, cz),
		Barrera = barrera,
		TextoCartel = textoCartel,
		Boton = boton,
		TextoBoton = textoBoton,
		Pedestales = pedestales,
		BloqueadaHasta = 0,
		EsperaHasta = 0,
		EstabaBloqueada = false,
		Aparicion = CFrame.new(cx, 4, lado * (BORDE_BASE + FONDO_BASE - 4)) * CFrame.Angles(0, (lado == 1) and 0 or math.pi, 0), -- mirando hacia la cinta
	}
end

local function estaEnBase(base, pos: Vector3): boolean
	local c = base.Centro
	return math.abs(pos.X - c.X) <= ANCHO_BASE / 2 and math.abs(pos.Z - c.Z) <= FONDO_BASE / 2
end

local function baseBloqueada(base): boolean
	return ahora() < base.BloqueadaHasta
end

-- ------------------------------------------------------------
-- Mascotas (la pieza visual)
-- ------------------------------------------------------------
-- Agrega una pieza pegada al cuerpo de la mascota
local function pieza(modelo: Model, cuerpo: BasePart, forma, tam: Vector3, color: Color3, offset: CFrame, material)
	local p = Instance.new("Part")
	p.Shape = forma
	p.Size = tam
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	p.Anchored = false
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.Massless = true
	p.CastShadow = false
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.CFrame = cuerpo.CFrame * offset
	local w = Instance.new("WeldConstraint")
	w.Part0 = cuerpo
	w.Part1 = p
	w.Parent = p
	p.Parent = modelo
	return p
end

-- Arma una mascota 3D con partes (cuerpo, cabeza, ojos, patas, orejas, cola)
-- Devuelve el modelo y su escala. El frente de la mascota mira hacia -Z.
local function crearMascota(def)
	local rareza = Config.Rarezas[def.Rareza]
	local nivel = rareza.Nivel
	local s = 1 + nivel * 0.15
	local c1 = def.Color
	local c2 = def.Color2 or c1
	local mat = def.Material or Enum.Material.SmoothPlastic
	local B, BL, CY = Enum.PartType.Ball, Enum.PartType.Block, Enum.PartType.Cylinder

	local modelo = Instance.new("Model")
	modelo.Name = def.Nombre

	local cuerpo = Instance.new("Part")
	cuerpo.Name = "Cuerpo"
	cuerpo.Shape = B
	cuerpo.Size = Vector3.new(2, 2, 2) * s
	cuerpo.Color = c1
	cuerpo.Material = mat
	cuerpo.Transparency = def.Transparencia or 0
	cuerpo.Anchored = true
	cuerpo.CanCollide = false
	cuerpo.CastShadow = false
	cuerpo.CFrame = CFrame.new()
	cuerpo.Parent = modelo
	modelo.PrimaryPart = cuerpo

	local t = def.Transparencia or 0
	local function P(forma, tam, color, offset, material)
		local p = pieza(modelo, cuerpo, forma, tam * s, color, offset, material or mat)
		p.Transparency = (color == c1 or color == c2) and t or 0
		return p
	end
	local function o(x, y, z, rx, ry, rz)
		return CFrame.new(x * s, y * s, z * s) * CFrame.Angles(math.rad(rx or 0), math.rad(ry or 0), math.rad(rz or 0))
	end

	-- Cabeza, panza, ojos, patas y cola
	P(B, Vector3.new(1.6, 1.6, 1.6), c1, o(0, 1.2, -0.7))
	P(B, Vector3.new(1.4, 1.4, 1.4), c2, o(0, -0.1, -0.45))
	for _, lx in ipairs({ -0.33, 0.33 }) do
		P(B, Vector3.new(0.45, 0.45, 0.45), Color3.new(1, 1, 1), o(lx, 1.35, -1.38), Enum.Material.SmoothPlastic)
		P(B, Vector3.new(0.25, 0.25, 0.25), Color3.fromRGB(15, 15, 20), o(lx, 1.35, -1.58), Enum.Material.SmoothPlastic)
	end
	P(B, Vector3.new(0.25, 0.25, 0.25), Color3.fromRGB(255, 120, 140), o(0, 1.08, -1.5), Enum.Material.SmoothPlastic) -- nariz
	for _, px in ipairs({ -0.55, 0.55 }) do
		for _, pz in ipairs({ -0.5, 0.5 }) do
			P(B, Vector3.new(0.65, 0.65, 0.65), c2, o(px, -0.9, pz))
		end
	end
	P(B, Vector3.new(0.6, 0.6, 0.6), c2, o(0, 0.1, 1.05)) -- cola

	-- Orejas y extras según la forma
	local forma = def.Forma
	if forma == "gato" or forma == "unicornio" then
		for _, lx in ipairs({ -0.45, 0.45 }) do
			P(BL, Vector3.new(0.5, 0.5, 0.3), c1, o(lx, 1.95, -0.7, 0, 0, 45))
		end
	elseif forma == "perro" then
		for _, lx in ipairs({ -0.85, 0.85 }) do
			P(BL, Vector3.new(0.3, 0.9, 0.6), c2, o(lx, 1.2, -0.7, 0, 0, lx > 0 and -15 or 15))
		end
	elseif forma == "oso" then
		for _, lx in ipairs({ -0.55, 0.55 }) do
			P(B, Vector3.new(0.55, 0.55, 0.55), c2, o(lx, 1.9, -0.7))
		end
	elseif forma == "conejo" then
		for _, lx in ipairs({ -0.3, 0.3 }) do
			P(BL, Vector3.new(0.3, 1.3, 0.4), c1, o(lx, 2.5, -0.7, 0, 0, lx > 0 and -8 or 8))
		end
	elseif forma == "pajaro" then
		P(BL, Vector3.new(0.5, 0.25, 0.5), Color3.fromRGB(255, 160, 30), o(0, 1.1, -1.55, 0, 45, 0), Enum.Material.SmoothPlastic)
		for _, lx in ipairs({ -1, 1 }) do
			P(BL, Vector3.new(0.2, 1, 1.2), c2, o(lx, 0.1, 0, 0, 0, lx > 0 and -20 or 20))
		end
	elseif forma == "dragon" then
		for _, lx in ipairs({ -0.4, 0.4 }) do
			P(BL, Vector3.new(0.2, 0.6, 0.2), Color3.fromRGB(255, 240, 200), o(lx, 2.05, -0.5, -20, 0, 0))
		end
		for _, lx in ipairs({ -1.3, 1.3 }) do
			P(BL, Vector3.new(1.4, 0.12, 1), c2, o(lx, 0.7, 0.3, 0, 0, lx > 0 and 25 or -25))
		end
	end
	if forma == "unicornio" then
		P(CY, Vector3.new(1, 0.25, 0.25), Color3.fromRGB(255, 230, 90), o(0, 2.2, -1.1, 0, 0, 70), Enum.Material.Neon)
	end
	if def.Corona then
		P(BL, Vector3.new(1, 0.35, 1), Color3.fromRGB(255, 210, 40), o(0, 2.15, -0.7), Enum.Material.Neon)
		for _, cx in ipairs({ -0.35, 0, 0.35 }) do
			P(BL, Vector3.new(0.2, 0.3, 0.2), Color3.fromRGB(255, 210, 40), o(cx, 2.45, -0.7, 0, 45, 0), Enum.Material.Neon)
		end
	end
	if def.Lentes then
		P(BL, Vector3.new(1.2, 0.3, 0.1), Color3.fromRGB(10, 10, 10), o(0, 1.35, -1.6), Enum.Material.SmoothPlastic)
	end
	if def.Auriculares then
		P(BL, Vector3.new(1.9, 0.18, 0.25), Color3.fromRGB(30, 30, 30), o(0, 2.05, -0.7), Enum.Material.SmoothPlastic)
		for _, lx in ipairs({ -0.85, 0.85 }) do
			P(B, Vector3.new(0.5, 0.5, 0.5), Color3.fromRGB(255, 50, 150), o(lx, 1.3, -0.7), Enum.Material.Neon)
		end
	end

	-- Brillo para las raras
	local luz = Instance.new("PointLight")
	luz.Color = rareza.Color
	luz.Range = 4 + nivel * 2
	luz.Brightness = (nivel >= 3) and (nivel * 0.5) or 0.3
	luz.Parent = cuerpo
	if nivel >= 4 then
		local brillo = Instance.new("Sparkles")
		brillo.SparkleColor = rareza.Color
		brillo.Parent = cuerpo
	end
	return modelo, s
end

local function textoMascota(def, linea2: string): string
	local rareza = Config.Rarezas[def.Rareza]
	local hex = rareza.Color:ToHex()
	return string.format(
		'<font color="#%s">%s</font>\n%s\n<font color="#%s"><b>%s</b></font>',
		hex, rareza.Nombre, def.Nombre, "7CFF6B", linea2
	)
end

-- ------------------------------------------------------------
-- Funciones de los jugadores
-- ------------------------------------------------------------
local function multiplicador(d): number
	local m = 1 + d.Renacimientos * Config.BonusRenacer
	if d.TienePaseX2 then
		m *= 2
	end
	if d.BoostRestante > 0 then
		m *= 2
	end
	return m
end

local function gananciaPorSegundo(d): number
	local total = 0
	for _, id in pairs(d.Mascotas) do
		local def = Config.PorId[id]
		if def then
			total += def.Ganancia
		end
	end
	return total * multiplicador(d)
end

local function lugaresUsados(d): number
	local n = 0
	for _ in pairs(d.Mascotas) do
		n += 1
	end
	return n
end

local function lugarLibre(d): number?
	for s = 1, Config.Lugares(d.Renacimientos) do
		if d.Mascotas[s] == nil then
			return s
		end
	end
	return nil
end

local function enviarEstado(jugador: Player)
	local d = Datos[jugador]
	if not d then
		return
	end
	EventoEstado:FireClient(jugador, {
		Monedas = d.Monedas,
		Ganancia = gananciaPorSegundo(d),
		Renacimientos = d.Renacimientos,
		CostoRenacer = Config.CostoRenacer(d.Renacimientos),
		Multiplicador = multiplicador(d),
		Usados = lugaresUsados(d),
		Lugares = Config.Lugares(d.Renacimientos),
		BoostRestante = d.BoostRestante,
		Cargando = d.Cargando ~= nil,
		LluviaRestante = math.max(0, lluviaHasta - ahora()),
	})
	if d.Stats then
		d.Stats.Monedas.Value = Config.Formato(d.Monedas)
		d.Stats.Renacimientos.Value = d.Renacimientos
	end
end

local alUsarMascotaDeBase -- se define más abajo

-- Dibuja (o borra) la mascota de un lugar de la base
local function dibujarLugar(base, lugar: number)
	local ped = base.Pedestales[lugar]
	if not ped then
		return
	end
	if ped.Visual then
		ped.Visual:Destroy()
		ped.Visual = nil
	end
	local dueno = base.Dueno
	local d = dueno and Datos[dueno]
	local id = d and d.Mascotas[lugar]
	if not id then
		return
	end
	local def = Config.PorId[id]
	local mascota, s = crearMascota(def)
	local cuerpo = mascota.PrimaryPart
	local mirar = CFrame.Angles(0, (base.Lado == 1) and 0 or math.pi, 0) -- mirando a la cinta
	mascota:PivotTo(CFrame.new(ped.Parte.Position + Vector3.new(0, 0.75 + 1.3 * s, 0)) * mirar)
	mascota:SetAttribute("Dueno", dueno.UserId)
	mascota:SetAttribute("PrecioVenta", math.floor(def.Precio * Config.PorcentajeVenta))
	mascota.Parent = base.Carpeta
	crearCartel(cuerpo, textoMascota(def, "$" .. Config.Formato(def.Ganancia) .. "/s"), UDim2.fromOffset(160, 75), 2.8 * s + 1, nil, 50)

	local prompt = Instance.new("ProximityPrompt")
	prompt.ActionText = "Robar"
	prompt.ObjectText = def.Nombre
	prompt.HoldDuration = Config.TiempoRobo
	prompt.MaxActivationDistance = 9
	prompt.RequiresLineOfSight = false
	prompt.Enabled = not baseBloqueada(base)
	prompt.Parent = cuerpo
	prompt.Triggered:Connect(function(quien)
		alUsarMascotaDeBase(quien, base, lugar)
	end)

	CollectionService:AddTag(mascota, "MascotaGirando")
	ped.Visual = mascota
end

local function actualizarPedestales(base)
	local d = base.Dueno and Datos[base.Dueno]
	local lugares = d and Config.Lugares(d.Renacimientos) or Config.LugaresBase
	for i, ped in ipairs(base.Pedestales) do
		local activo = i <= lugares
		ped.Parte.Transparency = activo and 0 or 0.75
		ped.Parte.Color = activo and Color3.fromRGB(240, 240, 240) or Color3.fromRGB(90, 90, 90)
	end
end

local function dibujarBase(base)
	for i = 1, #base.Pedestales do
		dibujarLugar(base, i)
	end
	actualizarPedestales(base)
end

-- ------------------------------------------------------------
-- Robos
-- ------------------------------------------------------------
local function terminarRobo(ladron: Player, exito: boolean)
	local d = Datos[ladron]
	if not d or not d.Cargando then
		return
	end
	local c = d.Cargando
	d.Cargando = nil
	if c.Parte then
		c.Parte:Destroy()
	end
	local def = Config.PorId[c.Id]
	local personaje = ladron.Character
	local hum = personaje and personaje:FindFirstChildOfClass("Humanoid")
	if hum then
		hum.WalkSpeed = 16
	end

	if exito then
		local lugar = lugarLibre(d)
		if lugar then
			d.Mascotas[lugar] = c.Id
			dibujarLugar(d.Base, lugar)
			avisar(ladron, "¡Robaste " .. def.Nombre .. "! 😈", true)
			if c.Desde and c.Desde.Parent then
				avisar(c.Desde, "😭 " .. ladron.DisplayName .. " te robó " .. def.Nombre, true)
			end
			if Config.Rarezas[def.Rareza].Nivel >= 5 then
				anunciar(ladron.DisplayName .. " robó " .. def.Nombre .. "! 😱", Config.Rarezas[def.Rareza].Color)
			end
			enviarEstado(ladron)
			return
		end
		avisar(ladron, "No tenés lugar libre, la mascota volvió a su dueño")
	end

	-- Devolver al dueño
	local od = c.Desde and Datos[c.Desde]
	if od then
		local lugar = (od.Mascotas[c.Lugar] == nil and c.Lugar <= Config.Lugares(od.Renacimientos)) and c.Lugar or lugarLibre(od)
		if lugar then
			od.Mascotas[lugar] = c.Id
			dibujarLugar(od.Base, lugar)
			avisar(c.Desde, "🛡️ Recuperaste tu " .. def.Nombre, true)
		end
		enviarEstado(c.Desde)
	end
	enviarEstado(ladron)
end

alUsarMascotaDeBase = function(jugador: Player, base, lugar: number)
	local dueno = base.Dueno
	if not dueno then
		return
	end
	local d = Datos[jugador]
	local od = Datos[dueno]
	if not d or not od then
		return
	end
	local id = od.Mascotas[lugar]
	if not id then
		return
	end
	local def = Config.PorId[id]

	-- El dueño lo vende
	if jugador == dueno then
		od.Mascotas[lugar] = nil
		local pago = math.floor(def.Precio * Config.PorcentajeVenta)
		od.Monedas += pago
		dibujarLugar(base, lugar)
		avisar(jugador, "Vendiste " .. def.Nombre .. " por $" .. Config.Formato(pago))
		enviarEstado(jugador)
		return
	end

	-- Otro jugador lo roba
	if baseBloqueada(base) then
		avisar(jugador, "🔒 Esa base está bloqueada")
		return
	end
	if d.Cargando then
		avisar(jugador, "Ya estás cargando una mascota")
		return
	end
	local personaje = jugador.Character
	local hum = personaje and personaje:FindFirstChildOfClass("Humanoid")
	local cabeza = personaje and personaje:FindFirstChild("Head")
	if not hum or not cabeza or hum.Health <= 0 then
		return
	end

	od.Mascotas[lugar] = nil
	dibujarLugar(base, lugar)

	local cargado, sc = crearMascota(def)
	cargado:PivotTo(cabeza.CFrame * CFrame.new(0, 1 + 1.3 * sc, 0))
	local cuerpoCargado = cargado.PrimaryPart
	cuerpoCargado.Anchored = false
	cuerpoCargado.Massless = true
	local soldadura = Instance.new("WeldConstraint")
	soldadura.Part0 = cabeza
	soldadura.Part1 = cuerpoCargado
	soldadura.Parent = cuerpoCargado
	cargado.Parent = personaje

	d.Cargando = { Id = id, Desde = dueno, Lugar = lugar, Parte = cargado, Inicio = ahora() }
	hum.WalkSpeed = Config.VelocidadCargando

	avisar(jugador, "¡Llevalo a TU base antes de que te atrapen!", true)
	avisar(dueno, "⚠️ ¡" .. jugador.DisplayName .. " te está robando " .. def.Nombre .. "! Tocalo para recuperarlo", true)
	enviarEstado(jugador)
	enviarEstado(dueno)
end

-- Revisa a los ladrones 5 veces por segundo
task.spawn(function()
	while true do
		task.wait(0.2)
		for jugador, d in pairs(Datos) do
			local c = d.Cargando
			if c then
				local personaje = jugador.Character
				local hum = personaje and personaje:FindFirstChildOfClass("Humanoid")
				local raiz = personaje and personaje:FindFirstChild("HumanoidRootPart")
				if not hum or not raiz or hum.Health <= 0 or not c.Parte.Parent then
					terminarRobo(jugador, false)
				elseif ahora() - c.Inicio > Config.TiempoLimiteRobo then
					avisar(jugador, "⏰ Se te acabó el tiempo, la mascota volvió")
					terminarRobo(jugador, false)
				elseif estaEnBase(d.Base, raiz.Position) then
					terminarRobo(jugador, true)
				else
					local pDueno = c.Desde and c.Desde.Character
					local raizDueno = pDueno and pDueno:FindFirstChild("HumanoidRootPart")
					if raizDueno and (raizDueno.Position - raiz.Position).Magnitude <= Config.DistanciaAtrapar then
						avisar(jugador, "🚨 ¡Te atraparon!", true)
						terminarRobo(jugador, false)
					end
				end
			end
		end
	end
end)

-- ------------------------------------------------------------
-- Botón de bloqueo
-- ------------------------------------------------------------
for _, base in ipairs(Bases) do
	base.Boton.Touched:Connect(function(golpe)
		local personaje = golpe.Parent
		local jugador = personaje and Players:GetPlayerFromCharacter(personaje)
		if not jugador or jugador ~= base.Dueno then
			return
		end
		if ahora() < base.EsperaHasta then
			return
		end
		base.BloqueadaHasta = ahora() + Config.DuracionBloqueo
		base.EsperaHasta = base.BloqueadaHasta + Config.EsperaBloqueo
		avisar(jugador, "🔒 Base bloqueada por " .. Config.DuracionBloqueo .. " segundos")
	end)
end

local function actualizarBloqueos()
	for _, base in ipairs(Bases) do
		local bloqueada = baseBloqueada(base)
		if bloqueada ~= base.EstabaBloqueada then
			base.EstabaBloqueada = bloqueada
			base.Barrera.Transparency = bloqueada and 0.4 or 1
			for _, ped in ipairs(base.Pedestales) do
				local prompt = ped.Visual and ped.Visual:FindFirstChildWhichIsA("ProximityPrompt", true)
				if prompt then
					prompt.Enabled = not bloqueada
				end
			end
		end
		if not base.Dueno then
			base.TextoBoton.Text = ""
		elseif bloqueada then
			base.TextoBoton.Text = "🔒 Bloqueada: " .. math.ceil(base.BloqueadaHasta - ahora()) .. "s"
		elseif ahora() < base.EsperaHasta then
			base.TextoBoton.Text = "Recargando: " .. math.ceil(base.EsperaHasta - ahora()) .. "s"
		else
			base.TextoBoton.Text = "Pisá para BLOQUEAR"
		end
	end
end

-- ------------------------------------------------------------
-- La cinta de mascotas
-- ------------------------------------------------------------
local carpetaCinta = Instance.new("Folder")
carpetaCinta.Name = "MascotasEnCinta"
carpetaCinta.Parent = workspace

local function elegirMascota()
	local hayLluvia = ahora() < lluviaHasta
	local total = 0
	local pesos = {}
	for i, def in ipairs(Config.Mascotas) do
		local p = def.Peso
		if hayLluvia and Config.Rarezas[def.Rareza].Nivel >= 3 then
			p *= Config.LluviaMult
		end
		pesos[i] = p
		total += p
	end
	local r = math.random() * total
	for i, p in ipairs(pesos) do
		r -= p
		if r <= 0 then
			return Config.Mascotas[i]
		end
	end
	return Config.Mascotas[1]
end

local function comprarDeCinta(jugador: Player, def, parte: Model)
	if parte:GetAttribute("Vendido") then
		return
	end
	local d = Datos[jugador]
	if not d then
		return
	end
	if d.Monedas < def.Precio then
		avisar(jugador, "Te faltan $" .. Config.Formato(def.Precio - d.Monedas))
		return
	end
	local lugar = lugarLibre(d)
	if not lugar then
		avisar(jugador, "Tu base está llena. Vendé una mascota o renacé para tener más lugar")
		return
	end
	parte:SetAttribute("Vendido", true)
	d.Monedas -= def.Precio
	d.Mascotas[lugar] = def.Id
	dibujarLugar(d.Base, lugar)
	parte:Destroy()
	avisar(jugador, "Compraste " .. def.Nombre .. " ✨")
	if Config.Rarezas[def.Rareza].Nivel >= 5 then
		anunciar(jugador.DisplayName .. " consiguió " .. def.Nombre .. "!", Config.Rarezas[def.Rareza].Color)
	end
	enviarEstado(jugador)
end

local function aparecerMascota()
	local def = elegirMascota()
	local parte, s = crearMascota(def)
	local cuerpo = parte.PrimaryPart
	local giro = CFrame.Angles(0, -math.pi / 2, 0) -- mirando hacia donde camina
	local y = ALTO_CINTA + 1.3 * s
	parte:PivotTo(CFrame.new(-LARGO_CINTA / 2 + 4, y, 0) * giro)
	parte.Parent = carpetaCinta
	crearCartel(cuerpo, textoMascota(def, "$" .. Config.Formato(def.Precio)), UDim2.fromOffset(170, 80), 2.8 * s + 1, nil, 70)

	local prompt = Instance.new("ProximityPrompt")
	prompt.ActionText = "Comprar $" .. Config.Formato(def.Precio)
	prompt.ObjectText = def.Nombre .. "  (+$" .. Config.Formato(def.Ganancia) .. "/s)"
	prompt.HoldDuration = 0.25
	prompt.MaxActivationDistance = 11
	prompt.RequiresLineOfSight = false
	prompt.Parent = cuerpo
	prompt.Triggered:Connect(function(jugador)
		comprarDeCinta(jugador, def, parte)
	end)

	if Config.Rarezas[def.Rareza].Nivel >= 5 then
		anunciar("¡Apareció " .. def.Nombre .. " en la cinta! 👀", Config.Rarezas[def.Rareza].Color)
	end

	-- El cuerpo está anclado y las demás partes están pegadas, así que movemos solo el cuerpo
	local tween = TweenService:Create(
		cuerpo,
		TweenInfo.new(Config.TiempoCinta, Enum.EasingStyle.Linear),
		{ CFrame = CFrame.new(LARGO_CINTA / 2 - 4, y, 0) * giro }
	)
	tween.Completed:Connect(function()
		if parte.Parent then
			parte:Destroy()
		end
	end)
	tween:Play()
end

task.spawn(function()
	while true do
		aparecerMascota()
		task.wait(Config.IntervaloAparicion)
	end
end)

-- ------------------------------------------------------------
-- Lluvia de Suerte
-- ------------------------------------------------------------
local function empezarLluvia(quien: string?)
	lluviaHasta = math.max(lluviaHasta, ahora()) + Config.LluviaDuracion
	local texto = "🍀 ¡LLUVIA DE SUERTE! Mascotas raras x" .. Config.LluviaMult .. " por " .. Config.LluviaDuracion .. "s"
	if quien then
		texto = quien .. " activó la " .. texto
	end
	anunciar(texto, Color3.fromRGB(90, 255, 120))
end

task.spawn(function()
	while true do
		task.wait(Config.LluviaCada)
		empezarLluvia(nil)
	end
end)

-- ------------------------------------------------------------
-- Ganancias cada segundo
-- ------------------------------------------------------------
task.spawn(function()
	while true do
		task.wait(1)
		for jugador, d in pairs(Datos) do
			d.Monedas += math.floor(gananciaPorSegundo(d))
			if d.BoostRestante > 0 then
				d.BoostRestante -= 1
			end
			enviarEstado(jugador)
		end
		actualizarBloqueos()
	end
end)

-- ------------------------------------------------------------
-- Renacer
-- ------------------------------------------------------------
EventoRenacer.OnServerEvent:Connect(function(jugador)
	local d = Datos[jugador]
	if not d then
		return
	end
	local costo = Config.CostoRenacer(d.Renacimientos)
	if d.Monedas < costo then
		avisar(jugador, "Necesitás $" .. Config.Formato(costo) .. " para renacer")
		return
	end
	-- Cancelar robos en curso que tengan que ver con este jugador
	terminarRobo(jugador, false)
	for otro, od in pairs(Datos) do
		if od.Cargando and od.Cargando.Desde == jugador then
			od.Cargando.Desde = nil
			terminarRobo(otro, false)
		end
	end
	d.Renacimientos += 1
	d.Monedas = Config.MonedasIniciales
	d.Mascotas = {}
	dibujarBase(d.Base)
	avisar(jugador, string.format("🌟 ¡Renaciste! Ahora ganás x%.1f y tenés %d lugares", multiplicador(d), Config.Lugares(d.Renacimientos)), true)
	anunciar(jugador.DisplayName .. " renació por " .. d.Renacimientos .. "ª vez 🌟", Color3.fromRGB(255, 220, 80))
	enviarEstado(jugador)
end)

-- ------------------------------------------------------------
-- Guardar y cargar
-- ------------------------------------------------------------
local function cargar(jugador: Player)
	if not almacen then
		return {}, true
	end
	for _ = 1, 3 do
		local ok, resultado = pcall(function()
			return almacen:GetAsync("j_" .. jugador.UserId)
		end)
		if ok then
			return resultado or {}, true
		end
		warn("No se pudieron cargar los datos de " .. jugador.Name .. ": " .. tostring(resultado))
		task.wait(1)
	end
	return {}, false
end

local function guardar(jugador: Player)
	local d = Datos[jugador]
	if not d or not d.SePuedeGuardar or not almacen then
		return
	end
	local mascotas = {}
	for lugar, id in pairs(d.Mascotas) do
		mascotas[tostring(lugar)] = id
	end
	local paquete = {
		Monedas = d.Monedas,
		Renacimientos = d.Renacimientos,
		Mascotas = mascotas,
		BoostRestante = d.BoostRestante,
		UltimaVez = os.time(),
	}
	for _ = 1, 3 do
		local ok, err = pcall(function()
			almacen:SetAsync("j_" .. jugador.UserId, paquete)
		end)
		if ok then
			return
		end
		warn("No se pudieron guardar los datos de " .. jugador.Name .. ": " .. tostring(err))
		task.wait(1)
	end
end

-- ------------------------------------------------------------
-- Entrada y salida de jugadores
-- ------------------------------------------------------------
local function llevarABase(jugador: Player)
	local d = Datos[jugador]
	local personaje = jugador.Character
	if d and personaje then
		personaje:PivotTo(d.Base.Aparicion)
	end
end

Players.PlayerAdded:Connect(function(jugador)
	local base = nil
	for _, b in ipairs(Bases) do
		if not b.Dueno then
			base = b
			break
		end
	end
	if not base then
		jugador:Kick("El servidor está lleno, probá en otro")
		return
	end
	base.Dueno = jugador

	local guardado, cargoBien = cargar(jugador)
	if not jugador.Parent then
		base.Dueno = nil
		return
	end

	local d = {
		Monedas = tonumber(guardado.Monedas) or Config.MonedasIniciales,
		Renacimientos = tonumber(guardado.Renacimientos) or 0,
		Mascotas = {},
		BoostRestante = tonumber(guardado.BoostRestante) or 0,
		Base = base,
		TienePaseX2 = false,
		Cargando = nil,
		SePuedeGuardar = cargoBien,
	}
	if type(guardado.Mascotas) == "table" then
		for k, id in pairs(guardado.Mascotas) do
			local lugar = tonumber(k)
			if lugar and Config.PorId[id] then
				d.Mascotas[lugar] = id
			end
		end
	end
	if not cargoBien then
		task.delay(5, function()
			avisar(jugador, "⚠️ No pudimos cargar tus datos. Salí y volvé a entrar para no perder progreso.", true)
		end)
	end

	if Config.PaseX2 ~= 0 then
		local ok, tiene = pcall(function()
			return MarketplaceService:UserOwnsGamePassAsync(jugador.UserId, Config.PaseX2)
		end)
		d.TienePaseX2 = ok and tiene or false
	end

	-- Tabla de puntajes (arriba a la derecha)
	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"
	local vMonedas = Instance.new("StringValue")
	vMonedas.Name = "Monedas"
	vMonedas.Parent = stats
	local vRenac = Instance.new("IntValue")
	vRenac.Name = "Renacimientos"
	vRenac.Parent = stats
	stats.Parent = jugador
	d.Stats = { Monedas = vMonedas, Renacimientos = vRenac }

	Datos[jugador] = d
	base.TextoCartel.Text = "Base de\n<b>" .. jugador.DisplayName .. "</b>"
	base.Piso:SetAttribute("Dueno", jugador.UserId)
	dibujarBase(base)

	-- Ganancias mientras no estaba
	if tonumber(guardado.UltimaVez) then
		local segundos = math.clamp(os.time() - guardado.UltimaVez, 0, Config.OfflineMaxSegundos)
		local extra = math.floor(gananciaPorSegundo(d) * segundos * Config.OfflinePorcentaje)
		if extra > 0 then
			d.Monedas += extra
			task.delay(4, function()
				if jugador.Parent then
					avisar(jugador, "💰 Mientras no estabas ganaste $" .. Config.Formato(extra), true)
				end
			end)
		end
	end

	jugador.CharacterAdded:Connect(function()
		task.wait(0.1)
		llevarABase(jugador)
	end)
	llevarABase(jugador)
	enviarEstado(jugador)
end)

local function liberarBase(base)
	base.Dueno = nil
	base.BloqueadaHasta = 0
	base.EsperaHasta = 0
	base.TextoCartel.Text = "Base libre"
	base.Piso:SetAttribute("Dueno", nil)
	for _, ped in ipairs(base.Pedestales) do
		if ped.Visual then
			ped.Visual:Destroy()
			ped.Visual = nil
		end
	end
	actualizarPedestales(base)
end

Players.PlayerRemoving:Connect(function(jugador)
	local d = Datos[jugador]
	if not d then
		return
	end
	-- Si alguien le estaba robando, la mascota vuelve antes de guardar
	for otro, od in pairs(Datos) do
		if od.Cargando and od.Cargando.Desde == jugador then
			terminarRobo(otro, false)
		end
	end
	-- Si él estaba robando, la mascota vuelve a su dueño
	terminarRobo(jugador, false)
	guardar(jugador)
	Datos[jugador] = nil
	liberarBase(d.Base)
end)

-- Guardado automático cada 90 segundos
task.spawn(function()
	while true do
		task.wait(90)
		for jugador in pairs(Datos) do
			task.spawn(guardar, jugador)
		end
	end
end)

-- Guardar todo si el servidor se apaga
game:BindToClose(function()
	local pendientes = 0
	for jugador in pairs(Datos) do
		pendientes += 1
		task.spawn(function()
			guardar(jugador)
			pendientes -= 1
		end)
	end
	local inicio = os.clock()
	while pendientes > 0 and os.clock() - inicio < 25 do
		task.wait(0.5)
	end
end)

-- ------------------------------------------------------------
-- Pagos con Robux
-- ------------------------------------------------------------
MarketplaceService.PromptGamePassPurchaseFinished:Connect(function(jugador, idPase, compro)
	if compro and idPase == Config.PaseX2 and Datos[jugador] then
		Datos[jugador].TienePaseX2 = true
		avisar(jugador, "🎉 ¡Gracias! Ahora ganás x2 monedas para siempre", true)
		enviarEstado(jugador)
	end
end)

MarketplaceService.ProcessReceipt = function(recibo)
	local jugador = Players:GetPlayerByUserId(recibo.PlayerId)
	local d = jugador and Datos[jugador]
	if not d then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	local producto = recibo.ProductId
	if producto == Config.ProductoBoost and producto ~= 0 then
		d.BoostRestante += Config.SegundosBoost
		avisar(jugador, "⚡ ¡Boost x2 activado!", true)
	elseif producto == Config.ProductoLluvia and producto ~= 0 then
		empezarLluvia(jugador.DisplayName)
	elseif producto == Config.ProductoMonedas and producto ~= 0 then
		local extra = math.max(5000, math.floor(gananciaPorSegundo(d) * 1800))
		d.Monedas += extra
		avisar(jugador, "💰 ¡Recibiste $" .. Config.Formato(extra) .. "!", true)
	else
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	enviarEstado(jugador)
	return Enum.ProductPurchaseDecision.PurchaseGranted
end

print("✅ " .. Config.NombreJuego .. " listo")

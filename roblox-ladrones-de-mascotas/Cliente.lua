-- ============================================================
--  LADRONES DE MASCOTAS - Cliente (pantalla del jugador)
--  Va en: StarterPlayer > StarterPlayerScripts  (LocalScript llamado "Cliente")
-- ============================================================

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local CollectionService = game:GetService("CollectionService")
local MarketplaceService = game:GetService("MarketplaceService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Eventos = ReplicatedStorage:WaitForChild("Eventos")
local EventoAviso = Eventos:WaitForChild("Aviso")
local EventoEstado = Eventos:WaitForChild("Estado")
local EventoRenacer = Eventos:WaitForChild("Renacer")
local EventoAnuncio = Eventos:WaitForChild("Anuncio")

local yo = Players.LocalPlayer
local estado = nil

-- ------------------------------------------------------------
-- Ayudas para armar la interfaz
-- ------------------------------------------------------------
local function nuevo(clase: string, props, padre: Instance?)
	local obj = Instance.new(clase)
	for k, v in pairs(props) do
		obj[k] = v
	end
	if padre then
		obj.Parent = padre
	end
	return obj
end

local function redondear(obj: Instance, radio: number?)
	nuevo("UICorner", { CornerRadius = UDim.new(0, radio or 12) }, obj)
end

local function borde(obj: Instance, color: Color3?)
	nuevo("UIStroke", { Thickness = 3, Color = color or Color3.fromRGB(20, 20, 30) }, obj)
end

local function botonAnimado(boton: GuiButton)
	local escala = nuevo("UIScale", { Scale = 1 }, boton)
	boton.MouseEnter:Connect(function()
		TweenService:Create(escala, TweenInfo.new(0.12), { Scale = 1.06 }):Play()
	end)
	boton.MouseLeave:Connect(function()
		TweenService:Create(escala, TweenInfo.new(0.12), { Scale = 1 }):Play()
	end)
	boton.MouseButton1Down:Connect(function()
		TweenService:Create(escala, TweenInfo.new(0.06), { Scale = 0.94 }):Play()
	end)
	boton.MouseButton1Up:Connect(function()
		TweenService:Create(escala, TweenInfo.new(0.1), { Scale = 1 }):Play()
	end)
end

local pantalla = nuevo("ScreenGui", {
	Name = "Interfaz",
	ResetOnSpawn = false,
	IgnoreGuiInset = false,
	ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
}, yo:WaitForChild("PlayerGui"))

-- ------------------------------------------------------------
-- Panel de monedas (abajo a la izquierda)
-- ------------------------------------------------------------
local panel = nuevo("Frame", {
	Size = UDim2.fromOffset(250, 96),
	Position = UDim2.new(0, 12, 1, -108),
	BackgroundColor3 = Color3.fromRGB(30, 30, 45),
	BackgroundTransparency = 0.15,
}, pantalla)
redondear(panel, 16)
borde(panel)

local textoMonedas = nuevo("TextLabel", {
	Size = UDim2.new(1, -16, 0, 44),
	Position = UDim2.fromOffset(8, 4),
	BackgroundTransparency = 1,
	Font = Enum.Font.FredokaOne,
	TextScaled = true,
	TextXAlignment = Enum.TextXAlignment.Left,
	TextColor3 = Color3.fromRGB(255, 225, 70),
	Text = "💰 $0",
}, panel)
borde(textoMonedas)

local textoGanancia = nuevo("TextLabel", {
	Size = UDim2.new(1, -16, 0, 24),
	Position = UDim2.fromOffset(8, 46),
	BackgroundTransparency = 1,
	Font = Enum.Font.FredokaOne,
	TextScaled = true,
	TextXAlignment = Enum.TextXAlignment.Left,
	TextColor3 = Color3.fromRGB(130, 255, 120),
	Text = "+$0/s",
}, panel)

local textoExtra = nuevo("TextLabel", {
	Size = UDim2.new(1, -16, 0, 20),
	Position = UDim2.fromOffset(8, 70),
	BackgroundTransparency = 1,
	Font = Enum.Font.GothamBold,
	TextScaled = true,
	TextXAlignment = Enum.TextXAlignment.Left,
	TextColor3 = Color3.fromRGB(200, 200, 230),
	Text = "",
}, panel)

-- ------------------------------------------------------------
-- Botones de la derecha: Renacer y Tienda
-- ------------------------------------------------------------
local botonRenacer = nuevo("TextButton", {
	Size = UDim2.fromOffset(190, 64),
	Position = UDim2.new(1, -202, 1, -150),
	BackgroundColor3 = Color3.fromRGB(255, 190, 40),
	Font = Enum.Font.FredokaOne,
	TextScaled = true,
	TextColor3 = Color3.new(1, 1, 1),
	Text = "🌟 RENACER",
	AutoButtonColor = true,
}, pantalla)
redondear(botonRenacer, 14)
borde(botonRenacer)
botonAnimado(botonRenacer)
nuevo("UIPadding", { PaddingLeft = UDim.new(0, 8), PaddingRight = UDim.new(0, 8), PaddingTop = UDim.new(0, 4), PaddingBottom = UDim.new(0, 4) }, botonRenacer)

local barraRenacer = nuevo("Frame", {
	Size = UDim2.new(0, 0, 0, 6),
	Position = UDim2.new(0, 0, 1, 2),
	BackgroundColor3 = Color3.fromRGB(120, 255, 120),
	BorderSizePixel = 0,
}, botonRenacer)
redondear(barraRenacer, 3)

-- Confirmación de renacer
local confirmar = nuevo("Frame", {
	Size = UDim2.fromOffset(340, 190),
	Position = UDim2.fromScale(0.5, 0.5),
	AnchorPoint = Vector2.new(0.5, 0.5),
	BackgroundColor3 = Color3.fromRGB(30, 30, 45),
	Visible = false,
	ZIndex = 20,
}, pantalla)
redondear(confirmar, 16)
borde(confirmar, Color3.fromRGB(255, 190, 40))
local textoConfirmar = nuevo("TextLabel", {
	Size = UDim2.new(1, -20, 0, 110),
	Position = UDim2.fromOffset(10, 10),
	BackgroundTransparency = 1,
	Font = Enum.Font.FredokaOne,
	TextScaled = true,
	TextWrapped = true,
	TextColor3 = Color3.new(1, 1, 1),
	Text = "",
	ZIndex = 21,
}, confirmar)
local botonSi = nuevo("TextButton", {
	Size = UDim2.fromOffset(145, 50),
	Position = UDim2.new(0, 15, 1, -62),
	BackgroundColor3 = Color3.fromRGB(80, 200, 90),
	Font = Enum.Font.FredokaOne,
	TextScaled = true,
	TextColor3 = Color3.new(1, 1, 1),
	Text = "¡Sí, renacer!",
	ZIndex = 21,
}, confirmar)
redondear(botonSi)
local botonNo = nuevo("TextButton", {
	Size = UDim2.fromOffset(145, 50),
	Position = UDim2.new(1, -160, 1, -62),
	BackgroundColor3 = Color3.fromRGB(200, 70, 70),
	Font = Enum.Font.FredokaOne,
	TextScaled = true,
	TextColor3 = Color3.new(1, 1, 1),
	Text = "Cancelar",
	ZIndex = 21,
}, confirmar)
redondear(botonNo)

botonRenacer.MouseButton1Click:Connect(function()
	if not estado then
		return
	end
	local proximo = 1 + (estado.Renacimientos + 1) * Config.BonusRenacer
	textoConfirmar.Text = string.format(
		"Renacer cuesta $%s.\nPerdés tus monedas y mascotas, pero ganás x%.1f para siempre y %d lugares.",
		Config.Formato(estado.CostoRenacer),
		proximo,
		Config.Lugares(estado.Renacimientos + 1)
	)
	confirmar.Visible = true
end)
botonNo.MouseButton1Click:Connect(function()
	confirmar.Visible = false
end)
botonSi.MouseButton1Click:Connect(function()
	confirmar.Visible = false
	EventoRenacer:FireServer()
end)

-- Tienda (solo aparece si configuraste algún ID de Robux)
local articulos = {}
if Config.PaseX2 ~= 0 then
	table.insert(articulos, { Texto = "💎 x2 Monedas PARA SIEMPRE", Color = Color3.fromRGB(80, 170, 255), Pase = Config.PaseX2 })
end
if Config.ProductoBoost ~= 0 then
	table.insert(articulos, { Texto = "⚡ Boost x2 (10 minutos)", Color = Color3.fromRGB(255, 140, 40), Producto = Config.ProductoBoost })
end
if Config.ProductoLluvia ~= 0 then
	table.insert(articulos, { Texto = "🍀 Lluvia de Suerte (todo el server)", Color = Color3.fromRGB(70, 200, 90), Producto = Config.ProductoLluvia })
end
if Config.ProductoMonedas ~= 0 then
	table.insert(articulos, { Texto = "💰 Bolsa de monedas", Color = Color3.fromRGB(230, 180, 30), Producto = Config.ProductoMonedas })
end

if #articulos > 0 then
	local botonTienda = nuevo("TextButton", {
		Size = UDim2.fromOffset(190, 56),
		Position = UDim2.new(1, -202, 1, -78),
		BackgroundColor3 = Color3.fromRGB(80, 200, 90),
		Font = Enum.Font.FredokaOne,
		TextScaled = true,
		TextColor3 = Color3.new(1, 1, 1),
		Text = "🛒 TIENDA",
	}, pantalla)
	redondear(botonTienda, 14)
	borde(botonTienda)
	botonAnimado(botonTienda)

	local tienda = nuevo("Frame", {
		Size = UDim2.fromOffset(360, 80 + #articulos * 70),
		Position = UDim2.fromScale(0.5, 0.5),
		AnchorPoint = Vector2.new(0.5, 0.5),
		BackgroundColor3 = Color3.fromRGB(30, 30, 45),
		Visible = false,
		ZIndex = 10,
	}, pantalla)
	redondear(tienda, 16)
	borde(tienda, Color3.fromRGB(80, 200, 90))
	nuevo("TextLabel", {
		Size = UDim2.new(1, -60, 0, 50),
		Position = UDim2.fromOffset(12, 8),
		BackgroundTransparency = 1,
		Font = Enum.Font.FredokaOne,
		TextScaled = true,
		TextXAlignment = Enum.TextXAlignment.Left,
		TextColor3 = Color3.new(1, 1, 1),
		Text = "🛒 Tienda",
		ZIndex = 11,
	}, tienda)
	local cerrar = nuevo("TextButton", {
		Size = UDim2.fromOffset(40, 40),
		Position = UDim2.new(1, -50, 0, 12),
		BackgroundColor3 = Color3.fromRGB(200, 70, 70),
		Font = Enum.Font.FredokaOne,
		TextScaled = true,
		TextColor3 = Color3.new(1, 1, 1),
		Text = "X",
		ZIndex = 11,
	}, tienda)
	redondear(cerrar, 10)
	cerrar.MouseButton1Click:Connect(function()
		tienda.Visible = false
	end)
	botonTienda.MouseButton1Click:Connect(function()
		tienda.Visible = not tienda.Visible
	end)

	for i, art in ipairs(articulos) do
		local b = nuevo("TextButton", {
			Size = UDim2.new(1, -24, 0, 58),
			Position = UDim2.fromOffset(12, 66 + (i - 1) * 70),
			BackgroundColor3 = art.Color,
			Font = Enum.Font.FredokaOne,
			TextScaled = true,
			TextColor3 = Color3.new(1, 1, 1),
			Text = art.Texto,
			ZIndex = 11,
		}, tienda)
		redondear(b)
		borde(b)
		botonAnimado(b)
		nuevo("UIPadding", { PaddingLeft = UDim.new(0, 10), PaddingRight = UDim.new(0, 10), PaddingTop = UDim.new(0, 8), PaddingBottom = UDim.new(0, 8) }, b)
		b.MouseButton1Click:Connect(function()
			if art.Pase then
				MarketplaceService:PromptGamePassPurchase(yo, art.Pase)
			else
				MarketplaceService:PromptProductPurchase(yo, art.Producto)
			end
		end)
	end
end

-- ------------------------------------------------------------
-- Avisos chiquitos (arriba al centro) y anuncios grandes
-- ------------------------------------------------------------
local listaAvisos = nuevo("Frame", {
	Size = UDim2.fromOffset(460, 300),
	Position = UDim2.new(0.5, 0, 0, 70),
	AnchorPoint = Vector2.new(0.5, 0),
	BackgroundTransparency = 1,
}, pantalla)
nuevo("UIListLayout", {
	Padding = UDim.new(0, 6),
	HorizontalAlignment = Enum.HorizontalAlignment.Center,
	SortOrder = Enum.SortOrder.LayoutOrder,
}, listaAvisos)

local contadorAvisos = 0
local function mostrarAviso(texto: string, importante: boolean)
	contadorAvisos += 1
	local caja = nuevo("TextLabel", {
		Size = UDim2.fromOffset(440, importante and 44 or 34),
		BackgroundColor3 = importante and Color3.fromRGB(200, 60, 60) or Color3.fromRGB(30, 30, 45),
		BackgroundTransparency = 0.1,
		Font = Enum.Font.FredokaOne,
		TextScaled = true,
		TextColor3 = Color3.new(1, 1, 1),
		Text = texto,
		LayoutOrder = contadorAvisos,
	}, listaAvisos)
	redondear(caja, 10)
	nuevo("UIPadding", { PaddingLeft = UDim.new(0, 10), PaddingRight = UDim.new(0, 10), PaddingTop = UDim.new(0, 4), PaddingBottom = UDim.new(0, 4) }, caja)
	-- Máximo 5 avisos a la vez
	local hijos = {}
	for _, h in ipairs(listaAvisos:GetChildren()) do
		if h:IsA("TextLabel") then
			table.insert(hijos, h)
		end
	end
	if #hijos > 5 then
		table.sort(hijos, function(a, b)
			return a.LayoutOrder < b.LayoutOrder
		end)
		hijos[1]:Destroy()
	end
	task.delay(importante and 5 or 3.5, function()
		if caja.Parent then
			local t = TweenService:Create(caja, TweenInfo.new(0.4), { BackgroundTransparency = 1, TextTransparency = 1 })
			t:Play()
			t.Completed:Wait()
			caja:Destroy()
		end
	end)
end

local anuncio = nuevo("TextLabel", {
	Size = UDim2.new(0.8, 0, 0, 60),
	Position = UDim2.new(0.5, 0, 0.28, 0),
	AnchorPoint = Vector2.new(0.5, 0.5),
	BackgroundTransparency = 1,
	Font = Enum.Font.FredokaOne,
	TextScaled = true,
	TextColor3 = Color3.new(1, 1, 1),
	TextStrokeTransparency = 0,
	Text = "",
	Visible = false,
}, pantalla)
local escalaAnuncio = nuevo("UIScale", { Scale = 1 }, anuncio)
local idAnuncio = 0

local function mostrarAnuncio(texto: string, color: Color3?)
	idAnuncio += 1
	local mio = idAnuncio
	anuncio.Text = texto
	anuncio.TextColor3 = color or Color3.new(1, 1, 1)
	anuncio.Visible = true
	escalaAnuncio.Scale = 0.3
	TweenService:Create(escalaAnuncio, TweenInfo.new(0.35, Enum.EasingStyle.Back), { Scale = 1 }):Play()
	task.delay(4, function()
		if mio == idAnuncio then
			anuncio.Visible = false
		end
	end)
end

EventoAviso.OnClientEvent:Connect(mostrarAviso)
EventoAnuncio.OnClientEvent:Connect(mostrarAnuncio)

-- ------------------------------------------------------------
-- Actualizar números (las monedas suben suavecito)
-- ------------------------------------------------------------
local monedasMostradas = 0

EventoEstado.OnClientEvent:Connect(function(nuevoEstado)
	estado = nuevoEstado
	textoGanancia.Text = string.format("+$%s/s   (x%.1f)", Config.Formato(estado.Ganancia), estado.Multiplicador)
	local extras = { string.format("📦 %d/%d lugares", estado.Usados, estado.Lugares) }
	if estado.BoostRestante > 0 then
		table.insert(extras, string.format("⚡ x2 %d:%02d", estado.BoostRestante // 60, estado.BoostRestante % 60))
	end
	if estado.LluviaRestante > 0 then
		table.insert(extras, "🍀 " .. math.ceil(estado.LluviaRestante) .. "s")
	end
	textoExtra.Text = table.concat(extras, "   ")
	local progreso = math.clamp(estado.Monedas / estado.CostoRenacer, 0, 1)
	barraRenacer.Size = UDim2.new(progreso, 0, 0, 6)
	botonRenacer.Text = "🌟 RENACER\n$" .. Config.Formato(estado.CostoRenacer)
	botonRenacer.BackgroundColor3 = progreso >= 1 and Color3.fromRGB(255, 190, 40) or Color3.fromRGB(120, 110, 90)
end)

RunService.RenderStepped:Connect(function(dt)
	if estado then
		monedasMostradas += (estado.Monedas - monedasMostradas) * math.min(1, dt * 8)
		if math.abs(estado.Monedas - monedasMostradas) < 1 then
			monedasMostradas = estado.Monedas
		end
		textoMonedas.Text = "💰 $" .. Config.Formato(monedasMostradas)
	end
end)

-- ------------------------------------------------------------
-- Mascotas de las bases: saltan y, si son tuyas, dicen "Vender"
-- ------------------------------------------------------------
local girando = {}

local function prepararMascota(modelo: Instance)
	if not modelo:IsA("Model") then
		return
	end
	local cuerpo = modelo:WaitForChild("Cuerpo", 5)
	if not cuerpo or not modelo.Parent then
		return
	end
	girando[modelo] = modelo:GetPivot()
	if modelo:GetAttribute("Dueno") == yo.UserId then
		local prompt = cuerpo:WaitForChild("ProximityPrompt", 5)
		if prompt then
			prompt.ActionText = "Vender $" .. Config.Formato(modelo:GetAttribute("PrecioVenta") or 0)
			prompt.HoldDuration = 1
		end
	end
end

for _, p in ipairs(CollectionService:GetTagged("MascotaGirando")) do
	task.spawn(prepararMascota, p)
end
CollectionService:GetInstanceAddedSignal("MascotaGirando"):Connect(function(p)
	task.spawn(prepararMascota, p)
end)
CollectionService:GetInstanceRemovedSignal("MascotaGirando"):Connect(function(p)
	girando[p] = nil
end)

local tiempo = 0
RunService.RenderStepped:Connect(function(dt)
	tiempo += dt
	for modelo, original in pairs(girando) do
		if modelo.Parent then
			-- cada mascota se mueve un poco distinto según su posición
			local fase = original.Position.X * 0.3 + original.Position.Z * 0.2
			local salto = math.abs(math.sin(tiempo * 3 + fase)) * 0.6
			local giro = CFrame.Angles(0, math.sin(tiempo * 0.8 + fase) * 0.6, 0)
			modelo:PivotTo(CFrame.new(original.Position + Vector3.new(0, salto, 0)) * giro * original.Rotation)
		else
			girando[modelo] = nil
		end
	end
end)

-- ------------------------------------------------------------
-- Cartel "TU BASE" arriba de tu base
-- ------------------------------------------------------------
local function marcarMiBase()
	local mapa = workspace:WaitForChild("Mapa")
	for _, carpeta in ipairs(mapa:GetChildren()) do
		local piso = carpeta:FindFirstChild("PisoBase")
		if piso and piso:GetAttribute("Dueno") == yo.UserId and not piso:FindFirstChild("MarcaTuBase") then
			local bb = nuevo("BillboardGui", {
				Name = "MarcaTuBase",
				Size = UDim2.fromOffset(220, 60),
				StudsOffset = Vector3.new(0, 18, 0),
				AlwaysOnTop = true,
				MaxDistance = 1000,
				Adornee = piso,
			}, piso)
			nuevo("TextLabel", {
				Size = UDim2.fromScale(1, 1),
				BackgroundTransparency = 1,
				Font = Enum.Font.FredokaOne,
				TextScaled = true,
				TextColor3 = Color3.fromRGB(255, 230, 80),
				TextStrokeTransparency = 0,
				Text = "⭐ TU BASE ⭐",
			}, bb)
		end
	end
end

task.spawn(function()
	while true do
		marcarMiBase()
		task.wait(3)
	end
end)

mostrarAviso("¡Bienvenido a " .. Config.NombreJuego .. "! Comprá mascotas en la cinta 🐾", false)

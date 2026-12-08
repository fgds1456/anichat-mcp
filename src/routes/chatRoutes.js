const express = require("express");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { InMemoryTransport } = require("@modelcontextprotocol/sdk/inMemory.js");
const { verificarAuth } = require("../middleware/authMiddleware");
const { crearServidorMcp } = require("../mcp/mcpServer");
const { getCatAll } = require("../db/catalogoDb");

const router = express.Router();

// Helper oficial vía transporte en memoria del SDK MCP
async function ejecutarToolMcp(usuario, nombreTool, args = {}) {
  const mcp = crearServidorMcp(usuario);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  const client = new Client({
    name: "anichat-web-client",
    version: "1.0.0",
  });

  await Promise.all([
    mcp.connect(serverTransport),
    client.connect(clientTransport),
  ]);

  try {
    const resultado = await client.callTool({
      name: nombreTool,
      arguments: args,
    });

    const texto = resultado?.content?.[0]?.text || "{}";
    try {
      return JSON.parse(texto);
    } catch {
      return texto;
    }
  } finally {
    await client.close();
    await mcp.close();
  }
}

router.post("/", verificarAuth, async (req, res) => {
  try {
    const { mensaje } = req.body;
    if (!mensaje || !mensaje.trim()) {
      return res.status(400).json({ error: "El campo mensaje es obligatorio." });
    }

    const textoLower = mensaje.toLowerCase();
    const herramientasEjecutadas = [];

    const perfil = await ejecutarToolMcp(req.user, "obtener_perfil_y_plan");
    herramientasEjecutadas.push({ tool: "obtener_perfil_y_plan", data: perfil });

    let contextoDatos = { perfil };

    if (
      textoLower.includes("lista") ||
      textoLower.includes("viendo") ||
      textoLower.includes("progreso") ||
      textoLower.includes("episodio")
    ) {
      const miLista = await ejecutarToolMcp(req.user, "consultar_mi_lista");
      herramientasEjecutadas.push({ tool: "consultar_mi_lista", data: miLista });
      contextoDatos.miLista = miLista;
    }

    if (
      textoLower.includes("anime") ||
      textoLower.includes("catálogo") ||
      textoLower.includes("catalogo") ||
      textoLower.includes("buscar") ||
      textoLower.includes("recomienda") ||
      textoLower.includes("acción") ||
      textoLower.includes("accion") ||
      textoLower.includes("drama") ||
      textoLower.includes("aventura")
    ) {
      const animes = await ejecutarToolMcp(req.user, "buscar_animes", { consulta: "" });
      herramientasEjecutadas.push({ tool: "buscar_animes", data: animes });
      contextoDatos.catalogo = animes;
    }

    // Si no cayó en ninguna palabra clave específica, mandar resumen de catálogo
    if (!contextoDatos.catalogo && !contextoDatos.miLista) {
      const animes = await ejecutarToolMcp(req.user, "buscar_animes", { consulta: "" });
      herramientasEjecutadas.push({ tool: "buscar_animes", data: animes });
      contextoDatos.catalogo = animes;
    }

    let respuestaTexto = "";
    const apiKey = process.env.GEMINI_API_KEY;

    if (apiKey && !apiKey.includes("tu_api_key")) {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

      const prompt = `
Eres el asistente de AniChat, una plataforma de anime con control de sesión y plan.
Responde en español de forma clara y amable usando ÚNICAMENTE estos datos reales obtenidos vía MCP:
${JSON.stringify(contextoDatos, null, 2)}

Reglas:
- Respeta siempre el plan (${perfil.plan}) y rol (${perfil.rol}) del usuario.
- Si un anime tiene bloqueado_por_plan: true, indícale que requiere plan PREMIUM.
- Mensaje del usuario: "${mensaje}"
`;
      const geminiRes = await model.generateContent(prompt);
      respuestaTexto = geminiRes.response.text();
    } else {
      const disponibles = (contextoDatos.catalogo || [])
        .map(
          (a) =>
            `• ${a.titulo} (${a.genero}, ${a.episodios_totales} eps)${
              a.bloqueado_por_plan ? " [Requiere PREMIUM]" : " [Disponible]"
            }`
        )
        .join("\n");

      respuestaTexto = `Hola ${perfil.nombre} (Plan: ${perfil.plan} | Rol: ${perfil.rol}). Aquí tienes lo que encontré en AniChat:\n${disponibles}`;
    }

    res.json({
      respuesta: respuestaTexto,
      usuario: perfil,
      herramientas_mcp: herramientasEjecutadas.map((h) => h.tool),
      datos_mcp: contextoDatos,
    });
  } catch (error) {
    res.status(500).json({ error: "Error en el flujo del chat.", detalle: error.message });
  }
});

// Ruta rápida para ver catálogo público/autenticado sin pasar por el chat
router.get("/catalogo", verificarAuth, async (req, res) => {
  try {
    const animes = await getCatAll("SELECT * FROM animes");
    const esPremium = req.user.plan === "PREMIUM" || req.user.rol === "ADMIN";
    res.json({
      animes: animes.map((a) => ({
        ...a,
        bloqueado_por_plan: Boolean(a.solo_premium) && !esPremium,
      })),
    });
  } catch (error) {
    res.status(500).json({ error: "Error al consultar catálogo.", detalle: error.message });
  }
});

module.exports = router;
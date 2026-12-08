const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { z } = require("zod");
const { getOne } = require("../db/cuentasDb");
const { getCatOne, getCatAll, runCatQuery } = require("../db/catalogoDb");

function crearServidorMcp(usuarioContexto) {
  const server = new McpServer({
    name: "anichat-mcp-server",
    version: "1.0.0",
  });

  // 1. Obtener perfil y plan actual (Base 1: cuentasDb)
  server.tool(
    "obtener_perfil_y_plan",
    "Obtiene el perfil, rol y plan (FREE/PREMIUM) del usuario autenticado.",
    {},
    async () => {
      const user = await getOne(
        "SELECT id, nombre, email, rol, plan FROM usuarios WHERE id = ?",
        [usuarioContexto.id]
      );
      return {
        content: [{ type: "text", text: JSON.stringify(user || usuarioContexto, null, 2) }],
      };
    }
  );

  // 2. Buscar animes en catálogo (Base 2: catalogoDb)
  server.tool(
    "buscar_animes",
    "Busca animes en el catálogo por título o género, respetando el plan FREE o PREMIUM.",
    {
      consulta: z.string().optional().describe("Palabra clave de título o género"),
    },
    async ({ consulta = "" }) => {
      const esPremium = usuarioContexto.plan === "PREMIUM" || usuarioContexto.rol === "ADMIN";
      const filas = await getCatAll("SELECT * FROM animes");

      const texto = consulta.trim().toLowerCase();
      const filtrados = filas.filter((anime) => {
        const coincideTexto =
          !texto ||
          anime.titulo.toLowerCase().includes(texto) ||
          anime.genero.toLowerCase().includes(texto);
        return coincideTexto;
      }).map((anime) => ({
        ...anime,
        bloqueado_por_plan: Boolean(anime.solo_premium) && !esPremium,
      }));

      return {
        content: [{ type: "text", text: JSON.stringify(filtrados, null, 2) }],
      };
    }
  );

  // 3. Consultar lista de seguimiento del usuario (Base 2: catalogoDb)
  server.tool(
    "consultar_mi_lista",
    "Consulta la lista de animes y progreso de episodios del usuario autenticado.",
    {},
    async () => {
      const lista = await getCatAll(
        `SELECT l.id, l.estado, l.episodio_actual, l.actualizado_en,
                a.id AS anime_id, a.titulo, a.genero, a.episodios_totales, a.solo_premium
         FROM listas_usuario l
         JOIN animes a ON a.id = l.anime_id
         WHERE l.usuario_id = ?`,
        [usuarioContexto.id]
      );

      return {
        content: [{ type: "text", text: JSON.stringify(lista, null, 2) }],
      };
    }
  );

  // 4. Actualizar progreso de episodio (Base 2: catalogoDb)
  server.tool(
    "actualizar_progreso_episodio",
    "Actualiza el episodio actual y estado de un anime en la lista del usuario.",
    {
      anime_id: z.number().int().positive(),
      episodio_actual: z.number().int().min(0),
      estado: z.enum(["pendiente", "viendo", "completado"]).optional(),
    },
    async ({ anime_id, episodio_actual, estado }) => {
      const anime = await getCatOne("SELECT * FROM animes WHERE id = ?", [anime_id]);
      if (!anime) {
        return {
          content: [{ type: "text", text: JSON.stringify({ error: "Anime no encontrado." }) }],
        };
      }

      const esPremium = usuarioContexto.plan === "PREMIUM" || usuarioContexto.rol === "ADMIN";
      if (anime.solo_premium && !esPremium) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                error: "Este anime requiere plan PREMIUM para gestionarse en tu lista completa.",
              }),
            },
          ],
        };
      }

      const epFinal = Math.min(episodio_actual, anime.episodios_totales);
      const estadoFinal =
        estado || (epFinal >= anime.episodios_totales ? "completado" : epFinal > 0 ? "viendo" : "pendiente");

      const registro = await getCatOne(
        "SELECT id FROM listas_usuario WHERE usuario_id = ? AND anime_id = ?",
        [usuarioContexto.id, anime_id]
      );

      if (registro) {
        await runCatQuery(
          `UPDATE listas_usuario
           SET episodio_actual = ?, estado = ?, actualizado_en = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [epFinal, estadoFinal, registro.id]
        );
      } else {
        await runCatQuery(
          `INSERT INTO listas_usuario (usuario_id, anime_id, estado, episodio_actual)
           VALUES (?, ?, ?, ?)`,
          [usuarioContexto.id, anime_id, estadoFinal, epFinal]
        );
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              ok: true,
              anime: anime.titulo,
              episodio_actual: epFinal,
              episodios_totales: anime.episodios_totales,
              estado: estadoFinal,
            }),
          },
        ],
      };
    }
  );

  return server;
}

module.exports = { crearServidorMcp };
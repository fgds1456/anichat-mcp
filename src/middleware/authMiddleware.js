const jwt = require("jsonwebtoken");
const { getOne } = require("../db/cuentasDb");

async function verificarAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

    if (!token) {
      return res.status(401).json({ error: "Token de autenticación requerido." });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || "clave_dev_anichat");
    const usuario = await getOne(
      "SELECT id, nombre, email, rol, plan FROM usuarios WHERE id = ?",
      [decoded.id]
    );

    if (!usuario) {
      return res.status(401).json({ error: "Usuario no encontrado." });
    }

    req.user = usuario;
    next();
  } catch (error) {
    return res.status(401).json({ error: "Token inválido o expirado." });
  }
}

function soloAdmin(req, res, next) {
  if (!req.user || req.user.rol !== "ADMIN") {
    return res.status(403).json({ error: "Acceso denegado: se requiere rol ADMIN." });
  }
  next();
}

module.exports = { verificarAuth, soloAdmin };
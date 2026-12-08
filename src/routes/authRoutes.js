const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { runQuery, getOne } = require("../db/cuentasDb");
const { verificarAuth } = require("../middleware/authMiddleware");

const router = express.Router();

// Registro de usuario
router.post("/register", async (req, res) => {
  try {
    const { nombre, email, password } = req.body;
    if (!nombre || !email || !password) {
      return res.status(400).json({ error: "Nombre, email y password son obligatorios." });
    }

    const existente = await getOne("SELECT id FROM usuarios WHERE email = ?", [email]);
    if (existente) {
      return res.status(409).json({ error: "Ese correo ya está registrado." });
    }

    const totalUsuarios = await getOne("SELECT COUNT(*) AS total FROM usuarios");
    const rolAsignado =
      totalUsuarios.total === 0 || email.toLowerCase().includes("admin") ? "ADMIN" : "USER";

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await runQuery(
      "INSERT INTO usuarios (nombre, email, password_hash, rol, plan) VALUES (?, ?, ?, ?, ?)",
      [nombre, email, passwordHash, rolAsignado, "FREE"]
    );

    const token = jwt.sign(
      { id: result.id, email, rol: rolAsignado },
      process.env.JWT_SECRET || "clave_dev_anichat",
      { expiresIn: "8h" }
    );

    res.status(201).json({
      mensaje: "Usuario registrado correctamente.",
      token,
      usuario: { id: result.id, nombre, email, rol: rolAsignado, plan: "FREE" },
    });
  } catch (error) {
    console.error("ERROR EN REGISTER:", error);
    res.status(500).json({ error: "Error al registrar usuario.", detalle: error.message });
  }
});

// Inicio de sesión
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "Email y password requeridos." });
    }

    const usuario = await getOne("SELECT * FROM usuarios WHERE email = ?", [email]);
    if (!usuario) {
      return res.status(401).json({ error: "Credenciales inválidas." });
    }

    const passwordValida = await bcrypt.compare(password, usuario.password_hash);
    if (!passwordValida) {
      return res.status(401).json({ error: "Credenciales inválidas." });
    }

    const token = jwt.sign(
      { id: usuario.id, email: usuario.email, rol: usuario.rol },
      process.env.JWT_SECRET || "clave_dev_anichat",
      { expiresIn: "8h" }
    );

    res.json({
      mensaje: "Inicio de sesión exitoso.",
      token,
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        email: usuario.email,
        rol: usuario.rol,
        plan: usuario.plan,
      },
    });
  } catch (error) {
    console.error("ERROR EN LOGIN:", error);
    res.status(500).json({ error: "Error al iniciar sesión.", detalle: error.message });
  }
});

// Perfil autenticado actual
router.get("/me", verificarAuth, (req, res) => {
  res.json({ usuario: req.user });
});

module.exports = router;
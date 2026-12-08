require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");

// Inicializa ambas bases de datos al arrancar
require("./db/cuentasDb");
require("./db/catalogoDb");

const authRoutes = require("./routes/authRoutes");
const pagoRoutes = require("./routes/pagoRoutes");
const chatRoutes = require("./routes/chatRoutes");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "../public")));

app.get("/api/health", (req, res) => {
  res.json({ ok: true, servicio: "AniChat API", estado: "activo" });
});

app.use("/api/auth", authRoutes);
app.use("/api/pagos", pagoRoutes);
app.use("/api/chat", chatRoutes);

app.listen(PORT, () => {
  console.log(`AniChat corriendo en http://localhost:${PORT}`);
});
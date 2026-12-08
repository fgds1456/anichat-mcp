const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const dbPath = process.env.CATALOGO_DB_PATH || "./data/catalogo.sqlite";
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const catalogoDb = new sqlite3.Database(dbPath);

catalogoDb.serialize(() => {
  catalogoDb.run(`
    CREATE TABLE IF NOT EXISTS animes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      titulo TEXT NOT NULL,
      genero TEXT NOT NULL,
      episodios_totales INTEGER NOT NULL,
      solo_premium INTEGER NOT NULL DEFAULT 0,
      sinopsis TEXT
    )
  `);

  catalogoDb.run(`
    CREATE TABLE IF NOT EXISTS listas_usuario (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL,
      anime_id INTEGER NOT NULL,
      estado TEXT NOT NULL DEFAULT 'pendiente',
      episodio_actual INTEGER NOT NULL DEFAULT 0,
      actualizado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (anime_id) REFERENCES animes(id)
    )
  `);

  catalogoDb.get("SELECT COUNT(*) AS total FROM animes", (err, row) => {
    if (!err && row && row.total === 0) {
      const insert = catalogoDb.prepare(`
        INSERT INTO animes (titulo, genero, episodios_totales, solo_premium, sinopsis)
        VALUES (?, ?, ?, ?, ?)
      `);
      insert.run("Frieren: Beyond Journey's End", "Aventura", 28, 0, "Una elfa maga reflexiona sobre el paso del tiempo tras derrotar al Rey Demonio.");
      insert.run("Jujutsu Kaisen", "Acción", 24, 0, "Un estudiante entra al mundo de la hechicería para exorcizar maldiciones.");
      insert.run("Oshi no Ko", "Drama", 11, 1, "Un médico renace vinculado al mundo del espectáculo y sus secretos.");
      insert.run("Cyberpunk: Edgerunners", "Sci-Fi", 10, 1, "Un joven de Night City se convierte en mercenario cibernético.");
      insert.finalize();
    }
  });
});

function runCatQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    catalogoDb.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });
}

function getCatOne(sql, params = []) {
  return new Promise((resolve, reject) => {
    catalogoDb.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function getCatAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    catalogoDb.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

module.exports = { catalogoDb, runCatQuery, getCatOne, getCatAll };
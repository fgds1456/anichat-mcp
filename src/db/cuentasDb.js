const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const dbPath = process.env.CUENTAS_DB_PATH || "./data/cuentas.sqlite";
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const cuentasDb = new sqlite3.Database(dbPath);

cuentasDb.serialize(() => {
  cuentasDb.run(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      rol TEXT NOT NULL DEFAULT 'USER',
      plan TEXT NOT NULL DEFAULT 'FREE',
      creado_en DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  cuentasDb.run(`
    CREATE TABLE IF NOT EXISTS suscripciones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL,
      proveedor TEXT NOT NULL DEFAULT 'stripe',
      estado TEXT NOT NULL DEFAULT 'inactiva',
      referencia_sesion TEXT,
      actualizado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    )
  `);
});

function runQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    cuentasDb.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });
}

function getOne(sql, params = []) {
  return new Promise((resolve, reject) => {
    cuentasDb.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function getAll(sql, params = []) {
  return new Promise((resolve, reject) => {
    cuentasDb.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

module.exports = { cuentasDb, runQuery, getOne, getAll };
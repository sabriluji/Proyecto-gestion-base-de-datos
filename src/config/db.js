// config/db.js
// MODULO DE CONEXION A SQL SERVER
// Por que: centraliza la conexion a la BD para que todas las rutas reutilicen
// un solo pool de conexiones (mejor rendimiento y menos codigo duplicado).
const sql = require('mssql');
require('dotenv').config();

function buildConfig() {
  // Lee variables de entorno (.env) para no hardcodear credenciales.
  const server = process.env.DB_SERVER || 'localhost';
  const port = parseInt(process.env.DB_PORT || '1433', 10);
  const database = process.env.DB_DATABASE || 'BancoAlimentos_test';
  const trusted = (process.env.DB_TRUSTED_CONNECTION || 'false').toLowerCase() === 'true';
  const cfg = {
    server,
    port,
    database,
    options: {
      encrypt: (process.env.DB_ENCRYPT || 'false').toLowerCase() === 'true',
      trustServerCertificate: (process.env.DB_TRUST_SERVER_CERTIFICATE || 'true').toLowerCase() === 'true',
      enableArithAbort: true
    }
  };
  if (trusted) {
    cfg.options.trustedConnection = true;
  } else {
    cfg.user = process.env.DB_USER;
    cfg.password = process.env.DB_PASSWORD;
  }
  return cfg;
}

let pool = null;

// getPool: obtiene (o crea) el pool de conexiones singleton.
async function getPool() {
  if (pool) return pool;
  pool = await sql.connect(buildConfig());
  return pool;
}

// execProc: ejecuta un procedimiento almacenado con parametros.
async function execProc(name, params = {}) {
  const p = await getPool();
  const request = p.request();
  for (const [k, v] of Object.entries(params)) {
    request.input(k, v);
  }
  return request.execute(name);
}

module.exports = { sql, getPool, execProc };
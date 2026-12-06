// middleware/auth.js
// MODULO DE AUTENTICACION Y AUTORIZACION
// Por que: protege endpoints por rol, emite JWT y gestiona el registro de personal interno.
// Contrasenas hasheadas con bcrypt (mecanismo de hash del framework).
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const { getPool } = require('../config/db');

// login: valida credenciales contra la tabla Usuarios (hash bcrypt).
// Acepta usuario o correo electronico como identificador de acceso.
async function login(username, password) {
  const pool = await getPool();
  const r = await pool.request().input('u', username)
    .query('SELECT * FROM Usuarios WHERE Username = @u OR Email = @u');
  const u = r.recordset[0];
  if (!u || !bcrypt.compareSync(password, u.PasswordHash)) return null;
  const token = jwt.sign({
    username: u.Username,
    role: u.Rol,
    orgId: u.OrgId,
    idDonante: u.IdDonante || null
  }, process.env.JWT_SECRET || 'secret', { expiresIn: '8h' });
  return { token, username: u.Username, role: u.Rol, orgId: u.OrgId, idDonante: u.IdDonante || null };
}

// register: registra un nuevo usuario con contrasena hasheada.
// Usado exclusivamente para personal interno (Administrador / Almacenista).
async function register(username, password, email, role, orgId = null, idDonante = null) {
  const pool = await getPool();
  const dup = await pool.request()
    .input('u', username)
    .input('e', email)
    .query('SELECT 1 AS existe FROM Usuarios WHERE Username = @u OR Email = @e');
  if (dup.recordset.length > 0) {
    throw new Error('Ya existe una cuenta con ese usuario o correo');
  }
  const hash = bcrypt.hashSync(password, 10);
  await pool.request()
    .input('u', username).input('h', hash).input('e', email).input('r', role)
    .input('o', orgId).input('d', idDonante)
    .query('INSERT INTO Usuarios (Username, PasswordHash, Email, Rol, OrgId, IdDonante) VALUES (@u, @h, @e, @r, @o, @d)');
  return { ok: true };
}

// authMiddleware: verifica el token JWT en el header Authorization.
function authMiddleware(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Token requerido' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET || 'secret');
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Token invalido' });
  }
}

// requireRole: restringe el acceso a los roles indicados.
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Sin permiso para esta operacion' });
    }
    next();
  };
}

module.exports = { login, register, authMiddleware, requireRole };
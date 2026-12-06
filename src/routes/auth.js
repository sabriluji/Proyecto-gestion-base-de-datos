// routes/auth.js
// Endpoints de autenticacion: login y registro de personal interno (solo Administrador).
const express = require('express');
const router = express.Router();
const { login, register, authMiddleware, requireRole } = require('../middleware/auth');

const ROLES_PERSONAL = ['Administrador', 'Almacenista'];

// POST /api/auth/login -> acceso para personal interno, organizaciones y donantes.
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'Usuario y contrasena requeridos' });
    }
    const result = await login(username, password);
    if (!result) return res.status(401).json({ error: 'Credenciales invalidas' });
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/auth/register -> registra cuentas de personal interno (solo Administrador).
// No permite registro publico de usuarios genericos; donantes y organizaciones
// tienen sus propios flujos (/api/donantes/registro y /api/organizaciones/registro).
router.post('/register', authMiddleware, requireRole('Administrador'), async (req, res) => {
  try {
    const username = String((req.body && req.body.username) || '').trim();
    const password = String((req.body && req.body.password) || '');
    const email = String((req.body && req.body.email) || '').trim().toLowerCase();
    const role = String((req.body && req.body.role) || '').trim();

    if (!username || !email || !password) {
      return res.status(400).json({ error: 'Usuario, correo y contrasena son obligatorios' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'La contrasena debe tener al menos 6 caracteres' });
    }
    if (!ROLES_PERSONAL.includes(role)) {
      return res.status(400).json({ error: 'El rol debe ser Administrador o Almacenista' });
    }

    await register(username, password, email, role, null, null);
    res.json({ ok: true, mensaje: 'Personal interno registrado' });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

module.exports = router;
// routes/alimentos.js
// Catalogo de alimentos: listado y registro.
const express = require('express');
const router = express.Router();
const { getPool } = require('../config/db');
const { authMiddleware, requireRole } = require('../middleware/auth');

// GET /api/alimentos -> lista alimentos (publico: catalogo visible en la vitrina del almacen)
router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query('SELECT IdAlimento, Nombre, Unidad FROM Alimentos ORDER BY IdAlimento');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/alimentos -> registra un alimento (solo Admin)
router.post('/', authMiddleware, requireRole('Administrador'), async (req, res) => {
  try {
    const nombre = String((req.body && req.body.nombre) || '').trim();
    const unidad = String((req.body && req.body.unidad) || '').trim();
    if (!nombre || !unidad) {
      return res.status(400).json({ error: 'Nombre y unidad son obligatorios' });
    }
    const pool = await getPool();
    const r = await pool.request()
      .input('nombre', nombre)
      .input('unidad', unidad)
      .query('INSERT INTO Alimentos (Nombre, Unidad) VALUES (@nombre, @unidad); SELECT CAST(SCOPE_IDENTITY() AS INT) AS IdAlimento;');
    res.json({ ok: true, mensaje: 'Alimento registrado', idAlimento: r.recordset[0].IdAlimento });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

module.exports = router;
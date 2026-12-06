// routes/lotes.js
// Gestion de lotes: listado, recepcion y seleccion del lote elegible por caducidad.
const express = require('express');
const router = express.Router();
const { getPool, execProc } = require('../config/db');
const { authMiddleware, requireRole } = require('../middleware/auth');

// GET /api/lotes -> lista lotes con donante y alimento (solo personal interno)
router.get('/', authMiddleware, requireRole('Administrador', 'Almacenista'), async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT L.IdLote, L.IdDonante, D.Nombre AS Donante, L.IdAlimento, A.Nombre AS Alimento, A.Unidad,
             L.Recepcion, L.Caducidad, L.Existencia
      FROM Lotes L
      JOIN Donantes D ON L.IdDonante = D.IdDonante
      JOIN Alimentos A ON L.IdAlimento = A.IdAlimento
      ORDER BY L.IdLote`);
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/lotes -> recibe un lote (SP RecibirLote), solo Almacenista/Admin
router.post('/', authMiddleware, requireRole('Almacenista', 'Administrador'), async (req, res) => {
  try {
    const idDonante = parseInt(req.body && req.body.idDonante, 10);
    const idAlimento = parseInt(req.body && req.body.idAlimento, 10);
    const existencia = parseInt(req.body && req.body.existencia, 10);
    const caducidad = req.body && req.body.caducidad;
    if (!Number.isInteger(idDonante) || !Number.isInteger(idAlimento) || !caducidad || !Number.isInteger(existencia) || existencia <= 0) {
      return res.status(400).json({ error: 'Donante, alimento, caducidad y existencia entera positiva son obligatorios' });
    }
    await execProc('RecibirLote', { IdDonante: idDonante, IdAlimento: idAlimento, Caducidad: caducidad, Existencia: existencia });
    res.json({ ok: true, mensaje: 'Lote recibido' });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// GET /api/lotes/elegible -> lote elegible por caducidad (SP LotePorCaducidad)
router.get('/elegible', authMiddleware, requireRole('Almacenista', 'Administrador'), async (req, res) => {
  try {
    const idAlimento = parseInt(req.query.alimento, 10);
    if (!Number.isInteger(idAlimento)) {
      return res.status(400).json({ error: 'Parametro alimento invalido' });
    }
    const r = await execProc('LotePorCaducidad', { IdAlimento: idAlimento });
    res.json(r.recordset);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

module.exports = router;
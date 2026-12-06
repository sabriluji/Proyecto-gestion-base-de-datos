// routes/salidas.js
// Gestion de salidas: listado y consulta del origen (lote, donante, organizacion).
const express = require('express');
const router = express.Router();
const { getPool, execProc } = require('../config/db');
const { authMiddleware, requireRole } = require('../middleware/auth');

// GET /api/salidas -> lista salidas con alimento, donante y caducidad (solo personal interno)
router.get('/', authMiddleware, requireRole('Administrador', 'Almacenista'), async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT SL.IdSalida, SL.IdDetalle, SL.IdLote, SL.Cantidad, SL.Fecha,
             A.Nombre AS Alimento, D.Nombre AS Donante, L.Caducidad
      FROM SalidasLote SL
      JOIN Lotes L ON SL.IdLote = L.IdLote
      JOIN Donantes D ON L.IdDonante = D.IdDonante
      JOIN DetalleSolicitudes DS ON SL.IdDetalle = DS.IdDetalle
      JOIN Alimentos A ON DS.IdAlimento = A.IdAlimento
      ORDER BY SL.IdSalida`);
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/salidas/:id/origen -> origen de la salida (SP ConsultarOrigenSalida)
router.get('/:id/origen', authMiddleware, requireRole('Administrador', 'Almacenista'), async (req, res) => {
  try {
    const r = await execProc('ConsultarOrigenSalida', { IdSalida: parseInt(req.params.id, 10) });
    res.json(r.recordset);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

module.exports = router;
// routes/solicitudes.js
// Gestion de solicitudes: listado, registro y surtido transaccional (FEFO via SP SurtirSolicitud).
const express = require('express');
const router = express.Router();
const { getPool, execProc } = require('../config/db');
const { authMiddleware, requireRole } = require('../middleware/auth');

// GET /api/solicitudes -> lista solicitudes con organizacion y renglones (solo personal interno)
router.get('/', authMiddleware, requireRole('Administrador', 'Almacenista'), async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT S.IdSolicitud, S.Folio, S.IdOrganizacion, O.Nombre AS Organizacion, O.Zona,
             S.Fecha, S.Estado,
             (SELECT COUNT(*) FROM DetalleSolicitudes D WHERE D.IdSolicitud = S.IdSolicitud) AS Renglones
      FROM Solicitudes S JOIN Organizaciones O ON S.IdOrganizacion = O.IdOrganizacion
      ORDER BY S.IdSolicitud DESC`);
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/solicitudes/:id -> detalle de solicitud y sus renglones
router.get('/:id', authMiddleware, requireRole('Administrador', 'Almacenista', 'Representante'), async (req, res) => {
  try {
    const pool = await getPool();
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'IdSolicitud invalido' });
    const sol = await pool.request().input('id', id).query(`
      SELECT S.*, O.Nombre AS Organizacion, O.Zona FROM Solicitudes S JOIN Organizaciones O ON S.IdOrganizacion=O.IdOrganizacion WHERE S.IdSolicitud=@id`);
    const cabecera = sol.recordset[0];
    if (!cabecera) return res.status(404).json({ error: 'Solicitud no encontrada' });
    if (req.user.role === 'Representante' && cabecera.IdOrganizacion !== req.user.orgId) {
      return res.status(403).json({ error: 'No tiene permiso para consultar solicitudes de otra organizacion' });
    }
    const det = await pool.request().input('id', id).query(`
      SELECT D.IdDetalle, D.IdAlimento, A.Nombre AS Alimento, A.Unidad, D.Cantidad FROM DetalleSolicitudes D JOIN Alimentos A ON D.IdAlimento=A.IdAlimento WHERE D.IdSolicitud=@id`);
    res.json({ solicitud: cabecera, detalles: det.recordset });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/solicitudes -> registra solicitud (SP RegistrarSolicitud), Representante/Admin
router.post('/', authMiddleware, requireRole('Representante', 'Administrador'), async (req, res) => {
  try {
    const idOrganizacion = parseInt(req.body && req.body.idOrganizacion, 10);
    const idAlimento = parseInt(req.body && req.body.idAlimento, 10);
    const cantidad = parseInt(req.body && req.body.cantidad, 10);
    if (!Number.isInteger(idOrganizacion) || !Number.isInteger(idAlimento) || !Number.isInteger(cantidad) || cantidad <= 0) {
      return res.status(400).json({ error: 'Organizacion, alimento y cantidad entera positiva son obligatorios' });
    }
    if (req.user.role === 'Representante' && req.user.orgId !== idOrganizacion) {
      return res.status(403).json({ error: 'No puede capturar solicitudes de otra organizacion' });
    }
    await execProc('RegistrarSolicitud', { IdOrganizacion: idOrganizacion, IdAlimento: idAlimento, Cantidad: cantidad });
    res.json({ ok: true, mensaje: 'Solicitud registrada' });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// POST /api/solicitudes/:id/surtir -> surtido transaccional (FEFO via SP SurtirSolicitud), Almacenista/Admin
router.post('/:id/surtir', authMiddleware, requireRole('Almacenista', 'Administrador'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'IdSolicitud invalido' });
  }
  try {
    await execProc('SurtirSolicitud', { IdSolicitud: id });
    res.json({ ok: true, mensaje: 'Solicitud surtida y confirmada' });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

module.exports = router;
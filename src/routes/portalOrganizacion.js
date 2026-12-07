// routes/portalOrganizacion.js
// PORTAL DE LA ORGANIZACION BENEFICIARIA
// Por que: el representante de una organizacion inicia sesion para capturar
// solicitudes con varios renglones (alimento + cantidad) y consultar su
// historial, sin acceso a los modulos internos del banco.
// El IdOrganizacion SIEMPRE se toma del JWT, nunca del cuerpo de la peticion,
// para que una organizacion no pueda capturar solicitudes de otra.
const express = require('express');
const router = express.Router();
const { getPool, execProc } = require('../config/db');
const { authMiddleware, requireRole } = require('../middleware/auth');

// GET /api/portal-organizacion/mi-panel
// Devuelve la organizacion, sus indicadores y sus solicitudes con renglones.
router.get('/mi-panel', authMiddleware, requireRole('Representante'), async (req, res) => {
  try {
    const orgId = req.user.orgId;
    if (!orgId) {
      return res.status(400).json({ error: 'La cuenta no esta vinculada a una organizacion' });
    }

    const pool = await getPool();
    const org = await pool.request().input('org', orgId)
      .query('SELECT IdOrganizacion, Nombre, Zona FROM Organizaciones WHERE IdOrganizacion = @org');
    if (org.recordset.length === 0) {
      return res.status(404).json({ error: 'La organizacion no existe' });
    }

    const kpis = await pool.request().input('org', orgId).query(`
      SELECT COUNT(*) AS Solicitudes,
             ISNULL(SUM(CASE WHEN Estado = 'Pendiente' THEN 1 ELSE 0 END), 0) AS Pendientes,
             ISNULL(SUM(CASE WHEN Estado = 'Confirmada' THEN 1 ELSE 0 END), 0) AS Confirmadas,
             ISNULL((
               SELECT SUM(sl.Cantidad)
               FROM SalidasLote sl
               INNER JOIN DetalleSolicitudes d ON d.IdDetalle = sl.IdDetalle
               INNER JOIN Solicitudes s2 ON s2.IdSolicitud = d.IdSolicitud
               WHERE s2.IdOrganizacion = @org AND s2.Estado = 'Confirmada'
             ), 0) AS AlimentosRecibidos
      FROM Solicitudes
      WHERE IdOrganizacion = @org`);

    const sols = await pool.request().input('org', orgId).query(`
      SELECT s.IdSolicitud, s.Folio, s.Fecha, s.Estado,
             COUNT(d.IdDetalle) AS Renglones,
             ISNULL(SUM(d.Cantidad), 0) AS Unidades
      FROM Solicitudes s
      LEFT JOIN DetalleSolicitudes d ON d.IdSolicitud = s.IdSolicitud
      WHERE s.IdOrganizacion = @org
      GROUP BY s.IdSolicitud, s.Folio, s.Fecha, s.Estado
      ORDER BY s.IdSolicitud DESC`);

    const det = await pool.request().input('org', orgId).query(`
      SELECT d.IdSolicitud, a.Nombre AS Alimento, a.Unidad, d.Cantidad
      FROM DetalleSolicitudes d
      INNER JOIN Solicitudes s ON s.IdSolicitud = d.IdSolicitud
      INNER JOIN Alimentos a ON a.IdAlimento = d.IdAlimento
      WHERE s.IdOrganizacion = @org
      ORDER BY d.IdDetalle`);

    const porSolicitud = {};
    for (const row of det.recordset) {
      (porSolicitud[row.IdSolicitud] = porSolicitud[row.IdSolicitud] || []).push({
        Alimento: row.Alimento,
        Unidad: row.Unidad,
        Cantidad: row.Cantidad
      });
    }

    const solicitudes = sols.recordset.map(s => ({
      ...s,
      Detalles: porSolicitud[s.IdSolicitud] || []
    }));

    res.json({ organizacion: org.recordset[0], kpis: kpis.recordset[0], solicitudes });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/portal-organizacion/catalogo
// Alimentos disponibles para armar los renglones de la solicitud.
router.get('/catalogo', authMiddleware, requireRole('Representante'), async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query('SELECT IdAlimento, Nombre, Unidad FROM Alimentos ORDER BY Nombre');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/portal-organizacion/solicitudes
// Registra una solicitud con varios renglones en una transaccion.
// El SP RegistrarSolicitudMulti genera el folio con Seq_Folios y devuelve
// IdSolicitud + Folio para mostrarlos en el portal.
router.post('/solicitudes', authMiddleware, requireRole('Representante'), async (req, res) => {
  try {
    const orgId = req.user.orgId;
    if (!orgId) {
      return res.status(400).json({ error: 'La cuenta no esta vinculada a una organizacion' });
    }

    const entrada = Array.isArray(req.body.detalles) ? req.body.detalles : [];
    const detalles = entrada
      .map(d => ({ idAlimento: parseInt(d.idAlimento, 10), cantidad: Number(d.cantidad) }));

    if (detalles.some(d => !Number.isInteger(d.idAlimento) || !Number.isInteger(d.cantidad) || d.cantidad <= 0)) {
      return res.status(400).json({ error: 'Cada renglon debe tener un alimento y una cantidad entera mayor a cero' });
    }

    if (detalles.length === 0) {
      return res.status(400).json({ error: 'Agrega al menos un alimento con cantidad mayor a cero' });
    }
    if (new Set(detalles.map(d => d.idAlimento)).size !== detalles.length) {
      return res.status(400).json({ error: 'No repitas el mismo alimento en la solicitud' });
    }

    const resultado = await execProc('RegistrarSolicitudMulti', {
      IdOrganizacion: orgId,
      DetallesJson: JSON.stringify(detalles)
    });
    const fila = resultado.recordset && resultado.recordset[0];

    res.json({
      ok: true,
      mensaje: 'Solicitud registrada',
      idSolicitud: fila ? fila.IdSolicitud : null,
      folio: fila ? fila.Folio : null
    });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

module.exports = router;

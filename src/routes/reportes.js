// routes/reportes.js
// Reportes avanzados: PIVOT, vigencia (CASE), ranking (DENSE_RANK) y fragmentacion.
const express = require('express');
const router = express.Router();
const { getPool } = require('../config/db');
const { authMiddleware, requireRole } = require('../middleware/auth');

// GET /api/reportes/inicio -> indicadores publicos de impacto desde la BD
router.get('/inicio', async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT
        (SELECT COUNT(*) FROM Donantes) AS Donantes,
        (SELECT COUNT(*) FROM Organizaciones) AS Organizaciones,
        (SELECT COUNT(*) FROM Lotes) AS Lotes,
        (SELECT ISNULL(SUM(Existencia), 0) FROM Lotes) +
          (SELECT ISNULL(SUM(Cantidad), 0) FROM SalidasLote) AS AlimentosRescatados,
        (SELECT ISNULL(SUM(Cantidad), 0) FROM SalidasLote) AS AlimentosEntregados`);
    res.json(r.recordset[0] || {});
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/reportes/pivot -> solicitudes surtidas por zona y mes
router.get('/pivot', authMiddleware, requireRole('Administrador', 'Almacenista'), async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT Zona,
        ISNULL([Octubre], 0) AS Octubre,
        ISNULL([Noviembre], 0) AS Noviembre,
        ISNULL([Diciembre], 0) AS Diciembre
      FROM (
        SELECT Organizaciones.Zona, Solicitudes.IdSolicitud,
          CASE MONTH(Solicitudes.Fecha)
            WHEN 10 THEN 'Octubre' WHEN 11 THEN 'Noviembre' WHEN 12 THEN 'Diciembre'
          END AS Mes
        FROM Solicitudes
        INNER JOIN Organizaciones ON Solicitudes.IdOrganizacion = Organizaciones.IdOrganizacion
        WHERE Solicitudes.Estado = 'Confirmada'
      ) AS Origen
      PIVOT (COUNT(IdSolicitud) FOR Mes IN ([Octubre],[Noviembre],[Diciembre])) AS PivotZona`);
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/reportes/vigencia -> clasificacion de lotes por vigencia (CASE)
router.get('/vigencia', authMiddleware, requireRole('Administrador', 'Almacenista'), async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT Lotes.IdLote, Alimentos.Nombre, Lotes.Caducidad, Lotes.Existencia,
        CASE
          WHEN Lotes.Caducidad < CAST(GETDATE() AS DATE) THEN 'Caducado'
          WHEN Lotes.Caducidad <= DATEADD(DAY, 7, CAST(GETDATE() AS DATE)) THEN 'Por caducar'
          ELSE 'Vigente'
        END AS Vigencia
      FROM Lotes INNER JOIN Alimentos ON Lotes.IdAlimento = Alimentos.IdAlimento
      ORDER BY Lotes.Caducidad`);
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/reportes/ranking -> DENSE_RANK de organizaciones por solicitudes surtidas
router.get('/ranking', authMiddleware, requireRole('Administrador', 'Almacenista'), async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT Organizaciones.Nombre, Organizaciones.Zona,
        COUNT(Solicitudes.IdSolicitud) AS SolicitudesSurtidas,
        DENSE_RANK() OVER (ORDER BY COUNT(Solicitudes.IdSolicitud) DESC) AS Posicion
      FROM Organizaciones
      LEFT JOIN Solicitudes ON Organizaciones.IdOrganizacion = Solicitudes.IdOrganizacion AND Solicitudes.Estado = 'Confirmada'
      GROUP BY Organizaciones.Nombre, Organizaciones.Zona`);
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/reportes/fragmentacion -> lotes por anio (fragmentacion horizontal)
router.get('/fragmentacion', authMiddleware, requireRole('Administrador', 'Almacenista'), async (req, res) => {
  try {
    const pool = await getPool();
    const r25 = await pool.request().query('SELECT * FROM Lotes_2025');
    const r26 = await pool.request().query('SELECT * FROM Lotes_2026');
    res.json({ lotes_2025: r25.recordset, lotes_2026: r26.recordset });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
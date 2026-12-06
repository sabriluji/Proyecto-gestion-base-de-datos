// routes/beneficiados.js
// Ventana publica "Beneficiados": muestra el ciclo completo de cada donacion.
// Por que: el visitante puede comprobar la trazabilidad donante -> lote ->
// organizacion beneficiaria sin iniciar sesion, usando solo datos no sensibles.
// Se exponen dos consultas de solo lectura; no se permite modificar informacion.
const express = require('express');
const router = express.Router();
const { getPool } = require('../config/db');

// GET /api/beneficiados -> indicadores y filas de trazabilidad.
// Los INNER JOIN garantizan que cada fila tenga la cadena completa
// (donante, lote, alimento, solicitud y organizacion); el orden pone primero
// las entregas mas recientes.
router.get('/', async (req, res) => {
  try {
    const pool = await getPool();

    const filas = await pool.request().query(`
      SELECT sl.IdSalida,
             sl.Cantidad,
             sl.Fecha,
             s.Folio,
             l.IdLote,
             d.Nombre AS Donante,
             a.Nombre AS Alimento,
             a.Unidad,
             o.Nombre AS Organizacion,
             o.Zona
      FROM SalidasLote sl
      INNER JOIN Lotes l ON l.IdLote = sl.IdLote
      INNER JOIN Donantes d ON d.IdDonante = l.IdDonante
      INNER JOIN Alimentos a ON a.IdAlimento = l.IdAlimento
      INNER JOIN DetalleSolicitudes ds ON ds.IdDetalle = sl.IdDetalle
      INNER JOIN Solicitudes s ON s.IdSolicitud = ds.IdSolicitud
      INNER JOIN Organizaciones o ON o.IdOrganizacion = s.IdOrganizacion
      ORDER BY sl.Fecha DESC, sl.IdSalida DESC`);

    const kpis = await pool.request().query(`
      SELECT ISNULL(SUM(sl.Cantidad), 0) AS AlimentosEntregados,
             COUNT(DISTINCT o.IdOrganizacion) AS Organizaciones,
             COUNT(DISTINCT l.IdDonante) AS Donantes,
             COUNT(DISTINCT l.IdLote) AS Lotes
      FROM SalidasLote sl
      INNER JOIN Lotes l ON l.IdLote = sl.IdLote
      INNER JOIN DetalleSolicitudes ds ON ds.IdDetalle = sl.IdDetalle
      INNER JOIN Solicitudes s ON s.IdSolicitud = ds.IdSolicitud
      INNER JOIN Organizaciones o ON o.IdOrganizacion = s.IdOrganizacion`);

    const organizaciones = await pool.request().query(`
      SELECT IdOrganizacion, Nombre, Zona
      FROM Organizaciones
      ORDER BY IdOrganizacion`);

    res.json({
      kpis: kpis.recordset[0] || {},
      filas: filas.recordset,
      organizaciones: organizaciones.recordset
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;

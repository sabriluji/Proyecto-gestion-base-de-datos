// routes/portal.js
// PORTAL DEL DONANTE
// Por que: permite que una persona registrada como donante inicie sesion y vea
// el impacto de sus donaciones (lotes entregados, cuanto se distribuyo y a que
// organizaciones beneficiarias llego), usando la trazabilidad Lotes -> SalidasLote.
const express = require('express');
const router = express.Router();
const { getPool } = require('../config/db');
const { authMiddleware, requireRole } = require('../middleware/auth');

// GET /api/portal/mi-panel -> perfil, indicadores, lotes y destinos del donante.
router.get('/mi-panel', authMiddleware, requireRole('Donante'), async (req, res) => {
  const idDonante = req.user.idDonante;
  if (!idDonante) {
    return res.status(400).json({ error: 'La cuenta no esta vinculada a un donante' });
  }

  try {
    const pool = await getPool();

    const perfil = await pool.request().input('id', idDonante)
      .query('SELECT IdDonante, Nombre, Correo FROM Donantes WHERE IdDonante = @id');
    if (!perfil.recordset.length) {
      return res.status(404).json({ error: 'Donante no encontrado' });
    }

    // Indicadores: lotes, unidades donadas, distribuidas y organizaciones alcanzadas.
    const kpis = await pool.request().input('id', idDonante).query(`
      SELECT
        (SELECT COUNT(*) FROM Lotes WHERE IdDonante = @id) AS Lotes,
        (SELECT ISNULL(SUM(Existencia), 0) FROM Lotes WHERE IdDonante = @id) AS Existencia,
        (SELECT ISNULL(SUM(sl.Cantidad), 0)
           FROM SalidasLote sl INNER JOIN Lotes l ON sl.IdLote = l.IdLote
           WHERE l.IdDonante = @id) AS Distribuido,
        (SELECT COUNT(DISTINCT s.IdOrganizacion)
           FROM SalidasLote sl
           INNER JOIN Lotes l ON sl.IdLote = l.IdLote
           INNER JOIN DetalleSolicitudes ds ON sl.IdDetalle = ds.IdDetalle
           INNER JOIN Solicitudes s ON ds.IdSolicitud = s.IdSolicitud
           WHERE l.IdDonante = @id) AS Organizaciones`);

    // Lotes donados con cantidad original (existencia + lo ya distribuido).
    const lotes = await pool.request().input('id', idDonante).query(`
      SELECT l.IdLote, a.Nombre AS Alimento, a.Unidad, l.Recepcion, l.Caducidad, l.Existencia,
        l.Existencia + ISNULL((SELECT SUM(sl.Cantidad) FROM SalidasLote sl WHERE sl.IdLote = l.IdLote), 0) AS Donado,
        ISNULL((SELECT SUM(sl.Cantidad) FROM SalidasLote sl WHERE sl.IdLote = l.IdLote), 0) AS Distribuido,
        CASE
          WHEN l.Caducidad < CAST(GETDATE() AS DATE) THEN 'Caducado'
          WHEN l.Caducidad <= DATEADD(DAY, 7, CAST(GETDATE() AS DATE)) THEN 'Por caducar'
          ELSE 'Vigente'
        END AS Vigencia
      FROM Lotes l
      INNER JOIN Alimentos a ON l.IdAlimento = a.IdAlimento
      WHERE l.IdDonante = @id
      ORDER BY l.Recepcion DESC, l.IdLote DESC`);

    // Trazabilidad: a que organizaciones y en que fecha llego cada alimento.
    const destinos = await pool.request().input('id', idDonante).query(`
      SELECT sl.IdSalida, s.Folio, o.Nombre AS Organizacion, o.Zona,
             a.Nombre AS Alimento, sl.Cantidad, sl.Fecha
      FROM SalidasLote sl
      INNER JOIN Lotes l ON sl.IdLote = l.IdLote
      INNER JOIN Alimentos a ON l.IdAlimento = a.IdAlimento
      INNER JOIN DetalleSolicitudes ds ON sl.IdDetalle = ds.IdDetalle
      INNER JOIN Solicitudes s ON ds.IdSolicitud = s.IdSolicitud
      INNER JOIN Organizaciones o ON s.IdOrganizacion = o.IdOrganizacion
      WHERE l.IdDonante = @id
      ORDER BY sl.Fecha DESC, sl.IdSalida DESC`);

    const k = kpis.recordset[0];
    res.json({
      perfil: perfil.recordset[0],
      kpis: { ...k, Donado: (k.Existencia || 0) + (k.Distribuido || 0) },
      lotes: lotes.recordset,
      destinos: destinos.recordset
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/portal/lotes -> el donante registra un lote recibido (su propia donacion).
// Requisito: recepcion de lotes con donante, alimento, recepcion, caducidad y existencia.
router.post('/lotes', authMiddleware, requireRole('Donante'), async (req, res) => {
  const idDonante = req.user.idDonante;
  if (!idDonante) {
    return res.status(400).json({ error: 'La cuenta no esta vinculada a un donante' });
  }

  const { idAlimento, recepcion, caducidad, existencia } = req.body || {};
  const idAlim = parseInt(idAlimento, 10);
  const cant = Number(existencia);
  if (!idAlim || !recepcion || !caducidad || !Number.isInteger(cant) || cant <= 0) {
    return res.status(400).json({ error: 'Completa alimento, fechas y existencia (entero mayor a cero)' });
  }
  if (String(caducidad) < String(recepcion)) {
    return res.status(400).json({ error: 'La caducidad no puede ser anterior a la recepcion' });
  }

  try {
    const pool = await getPool();
    const r = await pool.request()
      .input('d', idDonante).input('a', idAlim)
      .input('r', recepcion).input('c', caducidad).input('e', cant)
      .query(`INSERT INTO Lotes (IdDonante, IdAlimento, Recepcion, Caducidad, Existencia)
              VALUES (@d, @a, @r, @c, @e);
              SELECT CAST(SCOPE_IDENTITY() AS INT) AS IdLote;`);
    res.json({ ok: true, mensaje: 'Lote registrado', idLote: r.recordset[0].IdLote });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// POST /api/portal/alimentos -> alta de un alimento en el catalogo (nombre + unidad de medida).
router.post('/alimentos', authMiddleware, requireRole('Donante'), async (req, res) => {
  const { nombre, unidad } = req.body || {};
  if (!nombre || !unidad) {
    return res.status(400).json({ error: 'Nombre y unidad son obligatorios' });
  }

  try {
    const pool = await getPool();
    const existe = await pool.request().input('n', nombre)
      .query('SELECT IdAlimento FROM Alimentos WHERE LOWER(Nombre) = LOWER(@n)');
    if (existe.recordset.length) {
      return res.json({
        ok: true,
        idAlimento: existe.recordset[0].IdAlimento,
        mensaje: 'Ese alimento ya existe en el catalogo'
      });
    }

    const r = await pool.request().input('n', nombre).input('u', unidad)
      .query(`INSERT INTO Alimentos (Nombre, Unidad) VALUES (@n, @u);
              SELECT CAST(SCOPE_IDENTITY() AS INT) AS IdAlimento;`);
    res.json({
      ok: true,
      idAlimento: r.recordset[0].IdAlimento,
      mensaje: 'Alimento agregado al catalogo'
    });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

module.exports = router;

// routes/donantes.js
// Gestion de donantes: listado, registro administrativo, registro publico con
// cuenta de acceso (portal del donante) y acceso autorizado al campo cifrado.
const express = require('express');
const bcrypt = require('bcrypt');
const router = express.Router();
const { sql, getPool, execProc } = require('../config/db');
const { authMiddleware, requireRole } = require('../middleware/auth');

// GET /api/donantes -> lista donantes sin exponer el campo cifrado (solo personal interno)
router.get('/', authMiddleware, requireRole('Administrador', 'Almacenista'), async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query('SELECT IdDonante, Nombre, Correo FROM Donantes ORDER BY IdDonante');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/donantes/publico -> directorio publico de donantes con su impacto.
// Por que: la ventana Donantes debe mostrar las empresas y productores que
// donan, sin exponer el identificador fiscal ni el correo. Solo nombre,
// lotes, alimentos donados, distribuidos y organizaciones alcanzadas.
router.get('/publico', async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query(`
      WITH SalidasPorLote AS (
        SELECT IdLote, SUM(Cantidad) AS Distribuido
        FROM SalidasLote GROUP BY IdLote
      ),
      DestinosPorDonante AS (
        SELECT l.IdDonante, COUNT(DISTINCT s.IdOrganizacion) AS Organizaciones
        FROM SalidasLote sl
        INNER JOIN Lotes l ON l.IdLote = sl.IdLote
        INNER JOIN DetalleSolicitudes d ON d.IdDetalle = sl.IdDetalle
        INNER JOIN Solicitudes s ON s.IdSolicitud = d.IdSolicitud
        GROUP BY l.IdDonante
      ),
      AlimentosPorDonante AS (
        SELECT l.IdDonante, STRING_AGG(a.Nombre, ', ') WITHIN GROUP (ORDER BY a.Nombre) AS Alimentos
        FROM (SELECT DISTINCT IdDonante, IdAlimento FROM Lotes) l
        INNER JOIN Alimentos a ON a.IdAlimento = l.IdAlimento
        GROUP BY l.IdDonante
      )
      SELECT d.IdDonante, d.Nombre,
             COUNT(DISTINCT l.IdLote) AS Lotes,
             ISNULL(SUM(l.Existencia), 0) + ISNULL(SUM(sp.Distribuido), 0) AS Donado,
             ISNULL(SUM(sp.Distribuido), 0) AS Distribuido,
             ISNULL(dp.Organizaciones, 0) AS Organizaciones,
             ISNULL(ap.Alimentos, '') AS Alimentos
      FROM Donantes d
      LEFT JOIN Lotes l ON l.IdDonante = d.IdDonante
      LEFT JOIN SalidasPorLote sp ON sp.IdLote = l.IdLote
      LEFT JOIN DestinosPorDonante dp ON dp.IdDonante = d.IdDonante
      LEFT JOIN AlimentosPorDonante ap ON ap.IdDonante = d.IdDonante
      GROUP BY d.IdDonante, d.Nombre, dp.Organizaciones, ap.Alimentos
      ORDER BY Donado DESC, d.Nombre;`);
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/donantes -> registra un donante desde el modulo administrativo (solo Admin, SP RegistrarDonante)
router.post('/', authMiddleware, requireRole('Administrador'), async (req, res) => {
  try {
    const { nombre, correo, identificadorFiscal } = req.body || {};
    if (!String(nombre || '').trim()) {
      return res.status(400).json({ error: 'El nombre del donante es obligatorio' });
    }
    await execProc('RegistrarDonante', { Nombre: String(nombre).trim(), Correo: correo || null, IdentificadorFiscal: identificadorFiscal || null });
    res.json({ ok: true, mensaje: 'Donante registrado' });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// POST /api/donantes/registro -> registro publico de donante + cuenta de acceso.
// Por que: el donante necesita iniciar sesion para consultar sus donaciones en el portal.
// Se ejecuta en una transaccion: o se crean ambos registros o no se crea ninguno.
router.post('/registro', async (req, res) => {
  const { nombre, correo, identificadorFiscal, password } = req.body || {};
  if (!nombre || !correo || !password) {
    return res.status(400).json({ error: 'Nombre, correo y contrasena son obligatorios' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'La contrasena debe tener al menos 6 caracteres' });
  }

  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();

    // El correo funciona como nombre de usuario: debe ser unico.
    const dup = await new sql.Request(tx).input('e', correo)
      .query('SELECT 1 AS existe FROM Usuarios WHERE Username = @e OR Email = @e');
    if (dup.recordset.length) {
      await tx.rollback();
      return res.status(400).json({ error: 'Ya existe una cuenta con ese correo' });
    }

    // 1) Donante con identificador fiscal cifrado (AES-256).
    const ins = await new sql.Request(tx)
      .input('n', nombre).input('c', correo).input('f', identificadorFiscal || null)
      .query(`
        DECLARE @nuevo TABLE (IdDonante INT);
        OPEN SYMMETRIC KEY ClaveBanco DECRYPTION BY CERTIFICATE CertificadoBanco;
        INSERT INTO Donantes (Nombre, Correo, IdentificadorFiscal)
        OUTPUT INSERTED.IdDonante INTO @nuevo
        VALUES (@n, @c, ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), @f));
        CLOSE SYMMETRIC KEY ClaveBanco;
        SELECT IdDonante FROM @nuevo;`);
    const idDonante = ins.recordset[0].IdDonante;

    // 2) Cuenta de usuario vinculada al donante (contrasena con bcrypt).
    const hash = bcrypt.hashSync(password, 10);
    await new sql.Request(tx)
      .input('u', correo).input('h', hash).input('e', correo).input('d', idDonante)
      .query(`INSERT INTO Usuarios (Username, PasswordHash, Email, Rol, IdDonante)
              VALUES (@u, @h, @e, 'Donante', @d)`);

    await tx.commit();
    res.json({ ok: true, mensaje: 'Donante registrado. Ya puedes iniciar sesion con tu correo.', idDonante });
  } catch (e) {
    try { await tx.rollback(); } catch (_) { /* la transaccion ya termino */ }
    res.status(400).json({ error: e.message });
  }
});

// GET /api/donantes/descifrados -> lista donantes con campo descifrado (solo Admin)
router.get('/descifrados', authMiddleware, requireRole('Administrador'), async (req, res) => {
  try {
    const r = await execProc('ConsultarDonantesDescifrados');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/donantes/:id/fiscal -> descifra identificador fiscal (solo Admin)
router.get('/:id/fiscal', authMiddleware, requireRole('Administrador'), async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request()
      .input('id', parseInt(req.params.id, 10))
      .query(`
        OPEN SYMMETRIC KEY ClaveBanco DECRYPTION BY CERTIFICATE CertificadoBanco;
        SELECT IdDonante, Nombre, CONVERT(VARCHAR(200), DECRYPTBYKEY(IdentificadorFiscal)) AS IdentificadorFiscal
        FROM Donantes WHERE IdDonante = @id;
        CLOSE SYMMETRIC KEY ClaveBanco;`);
    res.json(r.recordset[0] || null);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;

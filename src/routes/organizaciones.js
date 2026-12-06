// routes/organizaciones.js
// Gestion de organizaciones beneficiarias: listado, registro y acceso al campo cifrado.
const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const { getPool, execProc, sql } = require('../config/db');
const { authMiddleware, requireRole } = require('../middleware/auth');

// GET /api/organizaciones -> lista organizaciones sin campo cifrado (publico: nombre y zona)
router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query('SELECT IdOrganizacion, Nombre, Zona FROM Organizaciones ORDER BY IdOrganizacion');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/organizaciones/resumen -> impacto publico por organizacion.
// Se agrega para que la ventana Organizaciones muestre, ademas de nombre y zona,
// cuantas solicitudes confirmadas recibio cada organizacion y cuantos alimentos
// se le han entregado. La consulta usa LEFT JOIN para incluir organizaciones que
// aun no tienen entregas y no duplica el conteo gracias a COUNT(DISTINCT).
router.get('/resumen', async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request().query(`
      SELECT o.IdOrganizacion, o.Nombre, o.Zona,
             COUNT(DISTINCT s.IdSolicitud) AS Solicitudes,
             ISNULL(SUM(sl.Cantidad), 0) AS AlimentosRecibidos,
             COUNT(DISTINCT d.IdAlimento) AS AlimentosDistintos,
             MAX(sl.Fecha) AS UltimaEntrega
      FROM Organizaciones o
      LEFT JOIN Solicitudes s ON s.IdOrganizacion = o.IdOrganizacion AND s.Estado = 'Confirmada'
      LEFT JOIN DetalleSolicitudes d ON d.IdSolicitud = s.IdSolicitud
      LEFT JOIN SalidasLote sl ON sl.IdDetalle = d.IdDetalle
      GROUP BY o.IdOrganizacion, o.Nombre, o.Zona
      ORDER BY AlimentosRecibidos DESC, o.Nombre`);
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// POST /api/organizaciones -> registra organizacion desde el modulo administrativo (solo Admin)
router.post('/', authMiddleware, requireRole('Administrador'), async (req, res) => {
  try {
    const { nombre, zona, documento } = req.body || {};
    if (!String(nombre || '').trim() || !String(zona || '').trim()) {
      return res.status(400).json({ error: 'Nombre y zona son obligatorios' });
    }
    await execProc('RegistrarOrganizacion', { Nombre: String(nombre).trim(), Zona: String(zona).trim(), Documento: documento || null });
    res.json({ ok: true, mensaje: 'Organizacion registrada' });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// POST /api/organizaciones/registro -> registro publico de organizacion + cuenta.
// Por que: la organizacion necesita credenciales para entrar a su portal.
// Se crea la organizacion (documento cifrado AES-256) y el usuario con rol
// Representante en una sola transaccion: si falla el usuario, no queda una
// organizacion huerfana. El username se deriva del IdOrganizacion para no
// exceder VARCHAR(50); el acceso se hace con el correo electronico.
router.post('/registro', async (req, res) => {
  const { nombre, zona, documento, email, password } = req.body;
  const nombreLimpio = String(nombre || '').trim();
  const zonaLimpia = String(zona || '').trim();
  const correo = String(email || '').trim().toLowerCase();
  const clave = String(password || '');

  if (!nombreLimpio || !zonaLimpia) {
    return res.status(400).json({ error: 'Nombre y zona son obligatorios' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    return res.status(400).json({ error: 'Correo electronico invalido' });
  }
  if (clave.length < 6) {
    return res.status(400).json({ error: 'La contrasena debe tener al menos 6 caracteres' });
  }

  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();

    const duplicado = await new sql.Request(tx).input('e', correo)
      .query('SELECT 1 FROM Usuarios WHERE Email = @e OR Username = @e');
    if (duplicado.recordset.length > 0) {
      throw new Error('El correo ya tiene una cuenta registrada');
    }

    const org = await new sql.Request(tx)
      .input('n', nombreLimpio).input('z', zonaLimpia).input('d', documento || null)
      .query(`
        DECLARE @Nueva TABLE (IdOrganizacion INT);
        OPEN SYMMETRIC KEY ClaveBanco DECRYPTION BY CERTIFICATE CertificadoBanco;
        INSERT INTO Organizaciones (Nombre, Zona, Documento)
        OUTPUT INSERTED.IdOrganizacion INTO @Nueva
        VALUES (@n, @z, ENCRYPTBYKEY(KEY_GUID('ClaveBanco'), @d));
        CLOSE SYMMETRIC KEY ClaveBanco;
        SELECT IdOrganizacion FROM @Nueva;`);

    const idOrganizacion = org.recordset[0].IdOrganizacion;
    const hash = bcrypt.hashSync(clave, 10);

    await new sql.Request(tx)
      .input('u', ('org' + idOrganizacion).slice(0, 50))
      .input('h', hash)
      .input('e', correo)
      .input('o', idOrganizacion)
      .query(`INSERT INTO Usuarios (Username, PasswordHash, Email, Rol, OrgId)
              VALUES (@u, @h, @e, 'Representante', @o)`);

    await tx.commit();
    res.json({ ok: true, mensaje: 'Organizacion registrada', idOrganizacion, email: correo });
  } catch (e) {
    try { await tx.rollback(); } catch (_) {}
    res.status(400).json({ error: e.message });
  }
});

// GET /api/organizaciones/descifradas -> lista con documento descifrado (solo Admin)
router.get('/descifradas', authMiddleware, requireRole('Administrador'), async (req, res) => {
  try {
    const r = await execProc('ConsultarOrganizacionesDescifradas');
    res.json(r.recordset);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// GET /api/organizaciones/:id/documento -> descifra documento (solo Admin)
router.get('/:id/documento', authMiddleware, requireRole('Administrador'), async (req, res) => {
  try {
    const pool = await getPool();
    const r = await pool.request()
      .input('id', parseInt(req.params.id, 10))
      .query(`
        OPEN SYMMETRIC KEY ClaveBanco DECRYPTION BY CERTIFICATE CertificadoBanco;
        SELECT IdOrganizacion, Nombre, CONVERT(VARCHAR(200), DECRYPTBYKEY(Documento)) AS Documento
        FROM Organizaciones WHERE IdOrganizacion = @id;
        CLOSE SYMMETRIC KEY ClaveBanco;`);
    res.json(r.recordset[0] || null);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
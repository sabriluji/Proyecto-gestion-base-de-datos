// tests/caso-aceptacion.js
// Suite ejecutable de pruebas de aceptacion, transacciones, triggers, permisos y cifrado.
// Ejecutar con: npm test
const assert = require('assert');
const express = require('express');
const cors = require('cors');
const { getPool } = require('../src/config/db');

function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use('/api/auth', require('../src/routes/auth'));
  app.use('/api/alimentos', require('../src/routes/alimentos'));
  app.use('/api/donantes', require('../src/routes/donantes'));
  app.use('/api/organizaciones', require('../src/routes/organizaciones'));
  app.use('/api/lotes', require('../src/routes/lotes'));
  app.use('/api/solicitudes', require('../src/routes/solicitudes'));
  app.use('/api/salidas', require('../src/routes/salidas'));
  app.use('/api/reportes', require('../src/routes/reportes'));
  app.use('/api/portal', require('../src/routes/portal'));
  app.use('/api/beneficiados', require('../src/routes/beneficiados'));
  app.use('/api/portal-organizacion', require('../src/routes/portalOrganizacion'));
  return app;
}

async function req(base, path, opts = {}) {
  const r = await fetch(base + path, opts);
  const text = await r.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: r.status, data };
}

async function loginAs(base, username, password) {
  const r = await req(base, '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  assert.strictEqual(r.status, 200, `Login fallido para ${username}`);
  return r.data.token;
}

(async () => {
  const app = createApp();
  const srv = app.listen(0);
  const base = 'http://127.0.0.1:' + srv.address().port;
  const pool = await getPool();

  let idAlimentoPrueba = null;
  const idsSolicitudes = [];
  const idsLotes = [];

  try {
    console.log('=== 1. AUTENTICACION POR ROL ===');
    const tokAdmin = await loginAs(base, 'admin', 'admin123');
    const tokAlm = await loginAs(base, 'almacen', 'almacen123');
    const tokRep = await loginAs(base, 'rep1', 'rep123');
    const tokDon = await loginAs(base, 'central', 'central123');
    console.log('OK: Tokens JWT obtenidos para Administrador, Almacenista, Representante y Donante.');

    console.log('\n=== 2. CASO DE ACEPTACION FEFO (7 unidades = 4 del lote 1 + 3 del lote 2) ===');
    const rAli = await req(base, '/api/alimentos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokAdmin },
      body: JSON.stringify({ nombre: 'Avena Prueba FEFO', unidad: 'kg' })
    });
    assert.strictEqual(rAli.status, 200, 'Admin debe poder crear alimento');
    idAlimentoPrueba = rAli.data.idAlimento;

    // Lote 1: caduca primero (2027-01-15), 4 unidades, Donante 1
    const rL1 = await req(base, '/api/lotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokAlm },
      body: JSON.stringify({ idDonante: 1, idAlimento: idAlimentoPrueba, caducidad: '2027-01-15', existencia: 4 })
    });
    assert.strictEqual(rL1.status, 200, 'Almacenista debe recibir lote 1');

    // Lote 2: caduca despues (2027-02-20), 5 unidades, Donante 2
    const rL2 = await req(base, '/api/lotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokAlm },
      body: JSON.stringify({ idDonante: 2, idAlimento: idAlimentoPrueba, caducidad: '2027-02-20', existencia: 5 })
    });
    assert.strictEqual(rL2.status, 200, 'Almacenista debe recibir lote 2');

    const lotesIniciales = (await pool.request().input('a', idAlimentoPrueba)
      .query('SELECT IdLote, IdDonante, Caducidad, Existencia FROM Lotes WHERE IdAlimento = @a ORDER BY Caducidad, IdLote')).recordset;
    assert.strictEqual(lotesIniciales.length, 2);
    const [loteA, loteB] = lotesIniciales;
    idsLotes.push(loteA.IdLote, loteB.IdLote);
    console.log(`Lotes recibidos: Lote ${loteA.IdLote} (cad 2027-01-15, ex=4), Lote ${loteB.IdLote} (cad 2027-02-20, ex=5)`);

    // Representante captura solicitud por 7 unidades
    const rSol = await req(base, '/api/portal-organizacion/solicitudes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokRep },
      body: JSON.stringify({ detalles: [{ idAlimento: idAlimentoPrueba, cantidad: 7 }] })
    });
    assert.strictEqual(rSol.status, 200, 'Representante debe poder capturar solicitud');
    const idSol1 = rSol.data.idSolicitud;
    idsSolicitudes.push(idSol1);
    console.log(`Solicitud creada: IdSolicitud=${idSol1}, Folio=${rSol.data.folio} (7 unidades)`);

    // Almacenista surte solicitud (FEFO via SP SurtirSolicitud)
    const rSurtir = await req(base, `/api/solicitudes/${idSol1}/surtir`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tokAlm }
    });
    assert.strictEqual(rSurtir.status, 200, 'Almacenista debe poder surtir solicitud');

    // Verificar existencias finales: 0 y 2
    const lotesFinales = (await pool.request().input('a', idAlimentoPrueba)
      .query('SELECT IdLote, Existencia FROM Lotes WHERE IdAlimento = @a ORDER BY Caducidad, IdLote')).recordset;
    assert.strictEqual(lotesFinales[0].Existencia, 0, 'Lote 1 debio quedar con 0 existencias');
    assert.strictEqual(lotesFinales[1].Existencia, 2, 'Lote 2 debio quedar con 2 existencias');

    // Verificar salidas exactas: 4 del lote 1 y 3 del lote 2
    const salidasSol1 = (await pool.request().input('s', idSol1).query(`
      SELECT sl.IdSalida, sl.IdLote, sl.Cantidad, sl.Fecha
      FROM SalidasLote sl
      INNER JOIN DetalleSolicitudes ds ON ds.IdDetalle = sl.IdDetalle
      WHERE ds.IdSolicitud = @s
      ORDER BY sl.IdSalida`)).recordset;
    assert.strictEqual(salidasSol1.length, 2);
    assert.strictEqual(salidasSol1[0].IdLote, loteA.IdLote);
    assert.strictEqual(salidasSol1[0].Cantidad, 4);
    assert.strictEqual(salidasSol1[1].IdLote, loteB.IdLote);
    assert.strictEqual(salidasSol1[1].Cantidad, 3);

    // Verificar estado Confirmada
    const estadoSol1 = (await pool.request().input('s', idSol1).query('SELECT Estado FROM Solicitudes WHERE IdSolicitud = @s')).recordset[0].Estado;
    assert.strictEqual(estadoSol1, 'Confirmada');

    // Verificar trazabilidad (SP ConsultarOrigenSalida)
    const rOrigen = await req(base, `/api/salidas/${salidasSol1[0].IdSalida}/origen`, {
      headers: { Authorization: 'Bearer ' + tokAlm }
    });
    assert.strictEqual(rOrigen.status, 200);
    assert.strictEqual(rOrigen.data[0].Donante, 'Supermercado La Central');
    assert.strictEqual(rOrigen.data[0].Organizacion, 'Comedor Comunitario Norte');
    console.log(`OK FEFO: Consumio 4 de Lote ${loteA.IdLote} (ex=0) y 3 de Lote ${loteB.IdLote} (ex=2). Estado=${estadoSol1}.`);
    console.log(`OK Trazabilidad: Salida ${salidasSol1[0].IdSalida} -> Lote ${loteA.IdLote} -> ${rOrigen.data[0].Donante} -> ${rOrigen.data[0].Organizacion}`);

    // Verificar que no se puede surtir una solicitud ya Confirmada
    const rSurtirDup = await req(base, `/api/solicitudes/${idSol1}/surtir`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tokAlm }
    });
    assert.strictEqual(rSurtirDup.status, 400);
    console.log(`OK Doble surtido bloqueado (${rSurtirDup.status}): ${rSurtirDup.data.error}`);

    // Verificar auditoria con Operacion y Usuario
    const audLote = (await pool.request().input('l', loteA.IdLote)
      .query('SELECT TOP 1 Operacion, Usuario, Existencia_Ant, Existencia_Nueva, FechaAct FROM LoteActualizado WHERE IdLote = @l ORDER BY IdAct DESC')).recordset[0];
    assert.strictEqual(audLote.Operacion, 'UPDATE');
    assert.ok(audLote.Usuario && audLote.Usuario.length > 0);
    assert.strictEqual(audLote.Existencia_Ant, 4);
    assert.strictEqual(audLote.Existencia_Nueva, 0);
    console.log(`OK Auditoria: Operacion=${audLote.Operacion}, Usuario=${audLote.Usuario}, Ant=${audLote.Existencia_Ant} -> Nuevo=${audLote.Existencia_Nueva}`);

    console.log('\n=== 3. ROLLBACK TRANSACCIONAL POR PRODUCTO INSUFICIENTE ===');
    const rSol2 = await req(base, '/api/portal-organizacion/solicitudes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokRep },
      body: JSON.stringify({ detalles: [{ idAlimento: idAlimentoPrueba, cantidad: 5 }] })
    });
    const idSol2 = rSol2.data.idSolicitud;
    idsSolicitudes.push(idSol2);

    const errAntes = (await pool.request().query("SELECT COUNT(*) AS c FROM Errores WHERE Procedimiento = 'SurtirSolicitud'")).recordset[0].c;
    const rSurtirFail = await req(base, `/api/solicitudes/${idSol2}/surtir`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tokAlm }
    });
    assert.strictEqual(rSurtirFail.status, 400);
    const exDespues = (await pool.request().input('l', loteB.IdLote).query('SELECT Existencia FROM Lotes WHERE IdLote = @l')).recordset[0].Existencia;
    const estSol2 = (await pool.request().input('s', idSol2).query('SELECT Estado FROM Solicitudes WHERE IdSolicitud = @s')).recordset[0].Estado;
    const errDespues = (await pool.request().query("SELECT COUNT(*) AS c FROM Errores WHERE Procedimiento = 'SurtirSolicitud'")).recordset[0].c;
    assert.strictEqual(exDespues, 2, 'Existencia debio revertirse a 2');
    assert.strictEqual(estSol2, 'Pendiente', 'Estado debio seguir Pendiente');
    assert.ok(errDespues > errAntes, 'Debio registrarse el error en tabla Errores');
    console.log(`OK Rollback: ${rSurtirFail.data.error} | Existencia intacta=${exDespues} | Estado=${estSol2} | Registrado en Errores.`);

    console.log('\n=== 4. VALIDACION DE TRIGGERS (trg_val_SalidasLote) ===');
    const idDetalleSol2 = (await pool.request().input('s', idSol2).query('SELECT TOP 1 IdDetalle FROM DetalleSolicitudes WHERE IdSolicitud = @s')).recordset[0].IdDetalle;

    // 4a) Lote caducado (IdLote=3 caduco 2026-01-20)
    let errCad = null;
    try {
      await pool.request().input('d', idDetalleSol2).query("INSERT INTO SalidasLote (IdDetalle, IdLote, Cantidad, Fecha) VALUES (@d, 3, 1, SYSDATETIME())");
    } catch (e) { errCad = e.message; }
    assert.ok(errCad && errCad.includes('caducado'), 'Trigger debio bloquear lote caducado');
    console.log('OK Trigger lote caducado:', errCad);

    // 4b) Lote de alimento distinto (IdLote=1 es Arroz, detalle pide Avena Prueba FEFO)
    let errAlim = null;
    try {
      await pool.request().input('d', idDetalleSol2).query("INSERT INTO SalidasLote (IdDetalle, IdLote, Cantidad, Fecha) VALUES (@d, 1, 1, SYSDATETIME())");
    } catch (e) { errAlim = e.message; }
    assert.ok(errAlim && errAlim.includes('no corresponde al alimento'), 'Trigger debio bloquear alimento distinto');
    console.log('OK Trigger alimento distinto:', errAlim);

    console.log('\n=== 5. VALIDACION DE PERMISOS (CUENTAS SIN PERMISO BLOQUEADAS) ===');
    const checks = [
      ['Representante intenta surtir', await req(base, `/api/solicitudes/${idSol2}/surtir`, { method: 'POST', headers: { Authorization: 'Bearer ' + tokRep } }), 403],
      ['Representante intenta pedir para otra org', await req(base, '/api/solicitudes', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokRep }, body: JSON.stringify({ idOrganizacion: 2, idAlimento: 1, cantidad: 1 }) }), 403],
      ['Almacenista intenta ver RFC descifrados', await req(base, '/api/donantes/descifrados', { headers: { Authorization: 'Bearer ' + tokAlm } }), 403],
      ['Almacenista intenta ver actas descifradas', await req(base, '/api/organizaciones/descifradas', { headers: { Authorization: 'Bearer ' + tokAlm } }), 403],
      ['Almacenista intenta crear personal interno', await req(base, '/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokAlm }, body: JSON.stringify({ username: 'tmp', password: 'password123', email: 't@t.com', role: 'Almacenista' }) }), 403],
      ['Donante intenta consultar lotes internos', await req(base, '/api/lotes', { headers: { Authorization: 'Bearer ' + tokDon } }), 403],
      ['Donante intenta crear alimento administrativo', await req(base, '/api/alimentos', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokDon }, body: JSON.stringify({ nombre: 'X', unidad: 'kg' }) }), 403],
      ['Sin token intenta crear organizacion admin', await req(base, '/api/organizaciones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre: 'X', zona: 'Norte' }) }), 401]
    ];
    for (const [desc, res, expected] of checks) {
      assert.strictEqual(res.status, expected, `${desc}: esperado ${expected}, obtenido ${res.status}`);
      console.log(`OK (${res.status}): ${desc}`);
    }

    console.log('\n=== 6. CIFRADO AES-256 Y ACCESO AUTORIZADO ===');
    const rDonDesc = await req(base, '/api/donantes/descifrados', { headers: { Authorization: 'Bearer ' + tokAdmin } });
    const rOrgDesc = await req(base, '/api/organizaciones/descifradas', { headers: { Authorization: 'Bearer ' + tokAdmin } });
    const rawDon = (await pool.request().query('SELECT TOP 1 IdentificadorFiscal FROM Donantes')).recordset[0].IdentificadorFiscal;
    assert.strictEqual(rDonDesc.status, 200);
    assert.strictEqual(rOrgDesc.status, 200);
    assert.ok(Buffer.isBuffer(rawDon), 'IdentificadorFiscal debe almacenarse en VARBINARY cifrado');
    assert.strictEqual(rDonDesc.data[0].IdentificadorFiscal, 'SLC850101AB1');
    assert.strictEqual(rOrgDesc.data[0].Documento, 'ACTA-2019-001');
    console.log(`OK Cifrado: VARBINARY(${rawDon.length} bytes) -> Admin descifra Donante=${rDonDesc.data[0].IdentificadorFiscal}, Org=${rOrgDesc.data[0].Documento}`);

    console.log('\n>>> TODAS LAS PRUEBAS DE ACEPTACION PASARON CORRECTAMENTE <<<');
  } finally {
    // Limpieza de datos temporales de prueba
    try {
      for (const s of idsSolicitudes) {
        await pool.request().input('s', s).query('DELETE sl FROM SalidasLote sl INNER JOIN DetalleSolicitudes ds ON ds.IdDetalle = sl.IdDetalle WHERE ds.IdSolicitud = @s');
        await pool.request().input('s', s).query('DELETE FROM DetalleSolicitudes WHERE IdSolicitud = @s');
        await pool.request().input('s', s).query('DELETE FROM Solicitudes WHERE IdSolicitud = @s');
      }
      for (const l of idsLotes) {
        await pool.request().input('l', l).query('DELETE FROM Lotes WHERE IdLote = @l');
      }
      if (idAlimentoPrueba) {
        await pool.request().input('a', idAlimentoPrueba).query('DELETE FROM Alimentos WHERE IdAlimento = @a');
      }
    } catch (cleanErr) {
      console.error('Aviso al limpiar datos de prueba:', cleanErr.message);
    }
    srv.close();
    process.exit(0);
  }
})().catch(e => {
  console.error('\nERROR EN PRUEBA:', e);
  process.exit(1);
});

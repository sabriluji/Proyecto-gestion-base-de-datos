// tests/comparar-planes.js
// Compara planes de ejecucion reales de SQL Server (SHOWPLAN_XML)
// con Clustered Index Scan (sin indice) vs Index Seek (con indice no agrupado)
// para IX_Donantes_Correo y IX_Lotes_Alimento_Caducidad.
const { getPool } = require('../src/config/db');

function parsePlanSummary(xml) {
  const ops = [...xml.matchAll(/PhysicalOp="([^"]+)"/g)].map(m => m[1]);
  const cost = (xml.match(/StatementSubTreeCost="([^"]+)"/) || [])[1] || 'N/A';
  const estIO = (xml.match(/EstimateIO="([^"]+)"/) || [])[1] || 'N/A';
  const estCPU = (xml.match(/EstimateCPU="([^"]+)"/) || [])[1] || 'N/A';
  const objIdx = [...xml.matchAll(/Index="\[([^\]]+)\]"/g)].map(m => m[1]);
  return {
    operadores: [...new Set(ops)],
    indicesUsados: [...new Set(objIdx)],
    costoSubarbol: Number(cost),
    estimateIO: Number(estIO),
    estimateCPU: Number(estCPU)
  };
}

async function getShowplan(pool, query) {
  const conn = await pool.connect();
  const req = conn.request();
  // SHOWPLAN_XML debe ejecutarse en su propio batch sobre la misma conexion/request
  await req.batch('SET SHOWPLAN_XML ON;');
  const res = await req.batch(query);
  await req.batch('SET SHOWPLAN_XML OFF;');
  const row = res.recordset && res.recordset[0];
  const xml = row ? Object.values(row)[0] : '';
  return parsePlanSummary(xml);
}

(async () => {
  const pool = await getPool();

  // 1) Donantes.Correo: Scan (forzando PK/Clustered sin usar IX_Donantes_Correo) vs Index Seek
  const qDonSin = "SELECT IdDonante, Nombre, Correo FROM Donantes WITH (INDEX(1)) WHERE Correo = 'donativos@lacentral.com';";
  const qDonCon = "SELECT IdDonante, Nombre, Correo FROM Donantes WITH (INDEX(IX_Donantes_Correo)) WHERE Correo = 'donativos@lacentral.com';";

  // 2) Lotes (IdAlimento, Caducidad): Scan vs Covering Index Seek (IX_Lotes_Alimento_Caducidad)
  const qLotSin = "SELECT IdLote, Caducidad, Existencia FROM Lotes WITH (INDEX(1)) WHERE IdAlimento = 1 AND Existencia > 0 AND Caducidad >= '2026-12-05' ORDER BY Caducidad ASC, IdLote ASC;";
  const qLotCon = "SELECT IdLote, Caducidad, Existencia FROM Lotes WITH (INDEX(IX_Lotes_Alimento_Caducidad)) WHERE IdAlimento = 1 AND Existencia > 0 AND Caducidad >= '2026-12-05' ORDER BY Caducidad ASC, IdLote ASC;";

  const pDonSin = await getShowplan(pool, qDonSin);
  const pDonCon = await getShowplan(pool, qDonCon);
  const pLotSin = await getShowplan(pool, qLotSin);
  const pLotCon = await getShowplan(pool, qLotCon);

  console.log(JSON.stringify({
    Donantes_Correo: { sin_indice: pDonSin, con_indice: pDonCon },
    Lotes_Alimento_Caducidad: { sin_indice: pLotSin, con_indice: pLotCon }
  }, null, 2));

  process.exit(0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});

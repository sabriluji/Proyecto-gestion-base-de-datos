const bcrypt = require('bcrypt');
const sql = require('mssql');
require('dotenv').config();
(async () => {
  const pool = await sql.connect({ server: process.env.DB_SERVER, port: parseInt(process.env.DB_PORT), database: process.env.DB_DATABASE, user: process.env.DB_USER, password: process.env.DB_PASSWORD, options: { encrypt: false, trustServerCertificate: true, enableArithAbort: true } });
  const users = [
    { u: 'admin', p: 'admin123', e: 'admin@banco.org', r: 'Administrador', o: null, d: null },
    { u: 'almacen', p: 'almacen123', e: 'almacen@banco.org', r: 'Almacenista', o: null, d: null },
    { u: 'rep1', p: 'rep123', e: 'rep1@org.org', r: 'Representante', o: 1, d: null },
    // Cuenta demo de donante vinculada a Supermercado La Central (IdDonante 1)
    { u: 'central', p: 'central123', e: 'donaciones@lacentral.com', r: 'Donante', o: null, d: 1 }
  ];
  for (const u of users) {
    const h = bcrypt.hashSync(u.p, 10);
    try {
      await pool.request().input('u', u.u).input('h', h).input('e', u.e).input('r', u.r).input('o', u.o).input('d', u.d)
        .query('INSERT INTO Usuarios (Username, PasswordHash, Email, Rol, OrgId, IdDonante) VALUES (@u, @h, @e, @r, @o, @d)');
      console.log('inserted', u.u);
    } catch (e) { console.log('skip', u.u, e.message); }
  }
  await pool.close();
})();
// src/server.js
// PUNTO DE ENTRADA DE LA APLICACION
// Por que: configura Express, registra rutas y sirve el frontend estatico.
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { getPool } = require('./config/db');
const authRoutes = require('./routes/auth');
const alimentosRoutes = require('./routes/alimentos');
const donantesRoutes = require('./routes/donantes');
const organizacionesRoutes = require('./routes/organizaciones');
const lotesRoutes = require('./routes/lotes');
const solicitudesRoutes = require('./routes/solicitudes');
const salidasRoutes = require('./routes/salidas');
const reportesRoutes = require('./routes/reportes');
const portalRoutes = require('./routes/portal');
const beneficiadosRoutes = require('./routes/beneficiados');
const portalOrganizacionRoutes = require('./routes/portalOrganizacion');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// Registro de rutas de la API
app.use('/api/auth', authRoutes);
app.use('/api/alimentos', alimentosRoutes);
app.use('/api/donantes', donantesRoutes);
app.use('/api/organizaciones', organizacionesRoutes);
app.use('/api/lotes', lotesRoutes);
app.use('/api/solicitudes', solicitudesRoutes);
app.use('/api/salidas', salidasRoutes);
app.use('/api/reportes', reportesRoutes);
app.use('/api/portal', portalRoutes);
app.use('/api/beneficiados', beneficiadosRoutes);
app.use('/api/portal-organizacion', portalOrganizacionRoutes);

// Health check: verifica la conexion a la BD.
app.get('/api/health', async (req, res) => {
  try { await getPool(); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Servidor escuchando en http://localhost:${port}`));